"""Small self-contained authentication module using PBKDF2 and HMAC-signed bearer tokens.
For larger deployments, use a managed identity provider and a persistent database service.
"""
import base64, hashlib, hmac, json, os, re, secrets, sqlite3, time
from pathlib import Path
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

DB_PATH = os.getenv('AUTH_DB_PATH', './routelab_auth.db')
SECRET = os.getenv('AUTH_SECRET_KEY', 'development-only-change-this-secret-before-deploying')
ALGORITHM_ITERATIONS = 310_000
bearer = HTTPBearer(auto_error=False)


def _db():
    path = Path(DB_PATH)
    if str(path.parent) not in ('', '.'):
        path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )''')
    conn.commit()
    return conn


def _hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, ALGORITHM_ITERATIONS)
    return f"pbkdf2_sha256${ALGORITHM_ITERATIONS}${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(digest).decode()}"


def _verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split('$')
        if algorithm != 'pbkdf2_sha256': return False
        actual = _hash_password(password, base64.urlsafe_b64decode(salt + '===' )).split('$')[-1]
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()


def _issue_token(user: dict) -> str:
    now = int(time.time())
    header = _b64(json.dumps({'alg':'HS256','typ':'JWT'}, separators=(',',':')).encode())
    payload = _b64(json.dumps({'sub':str(user['id']),'email':user['email'],'iat':now,'exp':now+43200}, separators=(',',':')).encode())
    message = f'{header}.{payload}'.encode()
    signature = _b64(hmac.new(SECRET.encode(), message, hashlib.sha256).digest())
    return f'{header}.{payload}.{signature}'


def _decode_token(token: str) -> dict:
    try:
        header, payload, signature = token.split('.')
        message = f'{header}.{payload}'.encode()
        expected = _b64(hmac.new(SECRET.encode(), message, hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected): raise ValueError('signature')
        data = json.loads(base64.urlsafe_b64decode(payload + '=' * (-len(payload) % 4)))
        if int(data['exp']) < int(time.time()): raise ValueError('expired')
        return data
    except Exception:
        raise HTTPException(status_code=401, detail='Session is invalid or expired. Please sign in again.')


def register_user(email: str, password: str) -> dict:
    email = email.strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or len(email) > 254:
        raise HTTPException(status_code=422, detail='Enter a valid email address.')
    if len(password) < 10 or len(password) > 128 or not re.search(r'[A-Za-z]', password) or not re.search(r'\d', password):
        raise HTTPException(status_code=422, detail='Password must be 10–128 characters and include at least one letter and one number.')
    conn = _db()
    try:
        cur = conn.execute('INSERT INTO users(email,password_hash,created_at) VALUES(?,?,?)', (email, _hash_password(password), int(time.time())))
        conn.commit()
        return {'id':cur.lastrowid, 'email':email}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail='An account with this email already exists.')
    finally:
        conn.close()


def authenticate_user(email: str, password: str) -> dict:
    conn = _db()
    try:
        row = conn.execute('SELECT id,email,password_hash FROM users WHERE email=?', (email.strip().lower(),)).fetchone()
        if not row or not _verify_password(password, row['password_hash']):
            raise HTTPException(status_code=401, detail='Email or password is incorrect.')
        return {'id':row['id'], 'email':row['email']}
    finally:
        conn.close()


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail='Sign in to continue.')
    claims = _decode_token(credentials.credentials)
    return {'id':int(claims['sub']), 'email':claims['email']}


def create_session(user: dict) -> dict:
    return {'access_token':_issue_token(user), 'token_type':'bearer', 'expires_in':43200, 'user':{'id':user['id'],'email':user['email']}}
