import sqlite3
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'demo_data.db'
con=sqlite3.connect(p)
con.executescript('''
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, region TEXT NOT NULL, product TEXT NOT NULL, revenue REAL NOT NULL, sold_at TEXT NOT NULL);
DELETE FROM sales;
INSERT INTO sales(region,product,revenue,sold_at) VALUES
('North','Laptop',1250,'2026-01-04'),('South','Phone',780,'2026-01-05'),('North','Phone',640,'2026-01-06'),('West','Laptop',1500,'2026-01-07'),('South','Tablet',420,'2026-01-08');
''')
con.commit();con.close();print(f'Created demo database: {p}')
