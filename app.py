from flask import Flask, request, jsonify, session
from flask_cors import CORS # type: ignore
import sqlite3
import hashlib
import os
from datetime import datetime
 
app = Flask(__name__)
app.secret_key = "sr_loja_secret_2024"
CORS(app, supports_credentials=True)
 
DB_PATH = "loja_sr.db"
 
# ─── BANCO DE DADOS ───────────────────────────────────────────────────────────
 
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn
 
def init_db():
    conn = get_db()
    c = conn.cursor()
 
    c.execute("""
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            senha TEXT NOT NULL,
            criado_em TEXT DEFAULT (datetime('now'))
        )
    """)
 
    c.execute("""
        CREATE TABLE IF NOT EXISTS produtos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            preco REAL NOT NULL,
            quantidade INTEGER NOT NULL DEFAULT 0,
            categoria TEXT NOT NULL,
            estoque_minimo INTEGER NOT NULL DEFAULT 5,
            criado_em TEXT DEFAULT (datetime('now'))
        )
    """)
 
    c.execute("""
        CREATE TABLE IF NOT EXISTS clientes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            contato TEXT NOT NULL,
            email TEXT,
            criado_em TEXT DEFAULT (datetime('now'))
        )
    """)
 
    c.execute("""
        CREATE TABLE IF NOT EXISTS vendas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cliente_id INTEGER NOT NULL,
            produto_id INTEGER NOT NULL,
            quantidade INTEGER NOT NULL,
            preco_unitario REAL NOT NULL,
            total REAL NOT NULL,
            data_venda TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (cliente_id) REFERENCES clientes(id),
            FOREIGN KEY (produto_id) REFERENCES produtos(id)
        )
    """)
 
    # Usuário admin padrão
    senha_hash = hashlib.sha256("admin123".encode()).hexdigest()
    c.execute("""
        INSERT OR IGNORE INTO usuarios (nome, email, senha)
        VALUES (?, ?, ?)
    """, ("Administrador", "admin@loja.com", senha_hash))
 
    # Dados de exemplo
    c.execute("SELECT COUNT(*) FROM produtos")
    if c.fetchone()[0] == 0:
        produtos = [
            ("Refrigerante 2L", 8.90, 50, "Bebidas", 10),
            ("Arroz 5kg", 24.90, 30, "Alimentos", 5),
            ("Feijão 1kg", 9.50, 25, "Alimentos", 5),
            ("Sabão em Pó 1kg", 12.00, 15, "Limpeza", 5),
            ("Óleo de Soja 900ml", 7.50, 20, "Alimentos", 5),
            ("Biscoito Recheado", 3.50, 3, "Alimentos", 8),
            ("Água Mineral 500ml", 2.00, 100, "Bebidas", 20),
            ("Detergente 500ml", 3.00, 10, "Limpeza", 5),
        ]
        c.executemany("INSERT INTO produtos (nome, preco, quantidade, categoria, estoque_minimo) VALUES (?,?,?,?,?)", produtos)
 
    c.execute("SELECT COUNT(*) FROM clientes")
    if c.fetchone()[0] == 0:
        clientes = [
            ("João Silva", "(11) 99999-0001", "joao@email.com"),
            ("Maria Souza", "(11) 99999-0002", "maria@email.com"),
            ("Pedro Lima", "(11) 99999-0003", "pedro@email.com"),
        ]
        c.executemany("INSERT INTO clientes (nome, contato, email) VALUES (?,?,?)", clientes)
 
    conn.commit()
    conn.close()
 
# ─── AUTH ─────────────────────────────────────────────────────────────────────
 
@app.route("/api/login", methods=["POST"])
def login():
    data = request.json
    email = data.get("email", "").strip()
    senha = data.get("senha", "").strip()
    if not email or not senha:
        return jsonify({"erro": "Preencha todos os campos"}), 400
 
    senha_hash = hashlib.sha256(senha.encode()).hexdigest()
    conn = get_db()
    user = conn.execute("SELECT * FROM usuarios WHERE email=? AND senha=?", (email, senha_hash)).fetchone()
    conn.close()
 
    if not user:
        return jsonify({"erro": "E-mail ou senha incorretos"}), 401
 
    session["usuario_id"] = user["id"]
    return jsonify({"ok": True, "nome": user["nome"], "email": user["email"]})
 
@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})
 
@app.route("/api/me", methods=["GET"])
def me():
    uid = session.get("usuario_id")
    if not uid:
        return jsonify({"erro": "Não autenticado"}), 401
    conn = get_db()
    user = conn.execute("SELECT id, nome, email FROM usuarios WHERE id=?", (uid,)).fetchone()
    conn.close()
    if not user:
        return jsonify({"erro": "Usuário não encontrado"}), 404
    return jsonify(dict(user))
 
# ─── DASHBOARD ────────────────────────────────────────────────────────────────
 
@app.route("/api/dashboard", methods=["GET"])
def dashboard():
    conn = get_db()
    total_vendas = conn.execute("SELECT COALESCE(SUM(total),0) as total FROM vendas").fetchone()["total"]
    total_produtos = conn.execute("SELECT COUNT(*) as c FROM produtos").fetchone()["c"]
    mais_vendido = conn.execute("""
        SELECT p.nome, SUM(v.quantidade) as qtd
        FROM vendas v JOIN produtos p ON v.produto_id = p.id
        GROUP BY v.produto_id ORDER BY qtd DESC LIMIT 1
    """).fetchone()
    estoque_baixo = conn.execute("""
        SELECT COUNT(*) as c FROM produtos WHERE quantidade <= estoque_minimo
    """).fetchone()["c"]
    conn.close()
    return jsonify({
        "total_vendas": total_vendas,
        "total_produtos": total_produtos,
        "mais_vendido": dict(mais_vendido) if mais_vendido else None,
        "estoque_baixo": estoque_baixo
    })
 
# ─── PRODUTOS ─────────────────────────────────────────────────────────────────
 
@app.route("/api/produtos", methods=["GET"])
def listar_produtos():
    q = request.args.get("q", "")
    conn = get_db()
    if q:
        rows = conn.execute("SELECT * FROM produtos WHERE nome LIKE ? OR categoria LIKE ?", (f"%{q}%", f"%{q}%")).fetchall()
    else:
        rows = conn.execute("SELECT * FROM produtos ORDER BY nome").fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])
 
@app.route("/api/produtos", methods=["POST"])
def criar_produto():
    d = request.json
    nome = d.get("nome", "").strip()
    preco = d.get("preco")
    quantidade = d.get("quantidade")
    categoria = d.get("categoria", "").strip()
    estoque_minimo = d.get("estoque_minimo", 5)
    if not nome or preco is None or quantidade is None or not categoria:
        return jsonify({"erro": "Preencha todos os campos"}), 400
    conn = get_db()
    conn.execute("INSERT INTO produtos (nome, preco, quantidade, categoria, estoque_minimo) VALUES (?,?,?,?,?)",
                 (nome, float(preco), int(quantidade), categoria, int(estoque_minimo)))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
@app.route("/api/produtos/<int:pid>", methods=["PUT"])
def editar_produto(pid):
    d = request.json
    conn = get_db()
    conn.execute("""UPDATE produtos SET nome=?, preco=?, quantidade=?, categoria=?, estoque_minimo=?
                    WHERE id=?""",
                 (d["nome"], float(d["preco"]), int(d["quantidade"]), d["categoria"], int(d.get("estoque_minimo",5)), pid))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
@app.route("/api/produtos/<int:pid>", methods=["DELETE"])
def excluir_produto(pid):
    conn = get_db()
    conn.execute("DELETE FROM produtos WHERE id=?", (pid,))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
# ─── CLIENTES ─────────────────────────────────────────────────────────────────
 
@app.route("/api/clientes", methods=["GET"])
def listar_clientes():
    q = request.args.get("q", "")
    conn = get_db()
    if q:
        rows = conn.execute("SELECT * FROM clientes WHERE nome LIKE ? OR contato LIKE ?", (f"%{q}%", f"%{q}%")).fetchall()
    else:
        rows = conn.execute("SELECT * FROM clientes ORDER BY nome").fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])
 
@app.route("/api/clientes", methods=["POST"])
def criar_cliente():
    d = request.json
    nome = d.get("nome", "").strip()
    contato = d.get("contato", "").strip()
    email = d.get("email", "").strip()
    if not nome or not contato:
        return jsonify({"erro": "Nome e contato são obrigatórios"}), 400
    conn = get_db()
    conn.execute("INSERT INTO clientes (nome, contato, email) VALUES (?,?,?)", (nome, contato, email))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
@app.route("/api/clientes/<int:cid>", methods=["PUT"])
def editar_cliente(cid):
    d = request.json
    conn = get_db()
    conn.execute("UPDATE clientes SET nome=?, contato=?, email=? WHERE id=?",
                 (d["nome"], d["contato"], d.get("email",""), cid))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
@app.route("/api/clientes/<int:cid>", methods=["DELETE"])
def excluir_cliente(cid):
    conn = get_db()
    conn.execute("DELETE FROM clientes WHERE id=?", (cid,))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})
 
# ─── VENDAS ───────────────────────────────────────────────────────────────────
 
@app.route("/api/vendas", methods=["GET"])
def listar_vendas():
    conn = get_db()
    rows = conn.execute("""
        SELECT v.*, c.nome as cliente_nome, p.nome as produto_nome
        FROM vendas v
        JOIN clientes c ON v.cliente_id = c.id
        JOIN produtos p ON v.produto_id = p.id
        ORDER BY v.data_venda DESC
    """).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])
 
@app.route("/api/vendas", methods=["POST"])
def registrar_venda():
    d = request.json
    cliente_id = d.get("cliente_id")
    produto_id = d.get("produto_id")
    quantidade = d.get("quantidade")
    if not cliente_id or not produto_id or not quantidade:
        return jsonify({"erro": "Preencha todos os campos"}), 400
 
    conn = get_db()
    produto = conn.execute("SELECT * FROM produtos WHERE id=?", (produto_id,)).fetchone()
    if not produto:
        conn.close()
        return jsonify({"erro": "Produto não encontrado"}), 404
    if produto["quantidade"] < int(quantidade):
        conn.close()
        return jsonify({"erro": f"Estoque insuficiente. Disponível: {produto['quantidade']}"}), 400
 
    total = produto["preco"] * int(quantidade)
    conn.execute("INSERT INTO vendas (cliente_id, produto_id, quantidade, preco_unitario, total) VALUES (?,?,?,?,?)",
                 (cliente_id, produto_id, int(quantidade), produto["preco"], total))
    conn.execute("UPDATE produtos SET quantidade = quantidade - ? WHERE id=?", (int(quantidade), produto_id))
    conn.commit()
 
    cliente = conn.execute("SELECT nome FROM clientes WHERE id=?", (cliente_id,)).fetchone()
    conn.close()
    return jsonify({
        "ok": True,
        "confirmacao": {
            "cliente": cliente["nome"],
            "produto": produto["nome"],
            "quantidade": quantidade,
            "preco_unitario": produto["preco"],
            "total": total
        }
    })
 
# ─── ESTOQUE ──────────────────────────────────────────────────────────────────
 
@app.route("/api/estoque", methods=["GET"])
def estoque():
    conn = get_db()
    rows = conn.execute("SELECT *, (quantidade <= estoque_minimo) as alerta FROM produtos ORDER BY quantidade ASC").fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])
 
if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)