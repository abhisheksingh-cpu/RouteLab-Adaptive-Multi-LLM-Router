from fastapi.testclient import TestClient
from app.main import app

def test_health():
    with TestClient(app) as c:
        r=c.get('/health'); assert r.status_code==200 and r.json()['status']=='ok'

def test_auth_register_login_and_protected_metrics(tmp_path, monkeypatch):
    from app.core import auth
    monkeypatch.setattr(auth, 'DB_PATH', str(tmp_path / 'users.db'))
    with TestClient(app) as c:
        blocked = c.get('/api/metrics')
        assert blocked.status_code == 401
        created = c.post('/api/auth/register', json={'email':'dev@example.com','password':'StrongPass123'})
        assert created.status_code == 200
        token = created.json()['access_token']
        assert c.get('/api/auth/me', headers={'Authorization':f'Bearer {token}'}).json()['email'] == 'dev@example.com'
        assert c.get('/api/metrics', headers={'Authorization':f'Bearer {token}'}).status_code == 200
        assert c.post('/api/auth/login', json={'email':'dev@example.com','password':'WrongPass123'}).status_code == 401
        assert c.post('/api/auth/login', json={'email':'dev@example.com','password':'StrongPass123'}).status_code == 200
