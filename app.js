// ═══════════════════════════════════════════════════════════════════
//  SISTEMA S&R — app.js
//  API Base URL — ajuste conforme seu servidor Flask
// ═══════════════════════════════════════════════════════════════════
 
const API = "http://localhost:5000/api";
 
// ─── ESTADO GLOBAL ──────────────────────────────────────────────────
const State = {
  user: null,
  paginaAtual: "login",
  confirmacaoVenda: null,
};
 
// ─── UTILITÁRIOS ────────────────────────────────────────────────────
 
async function api(method, endpoint, body = null) {
  const opts = {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + endpoint, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || "Erro desconhecido");
  return data;
}
 
function fmt(valor) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);
}
 
function toast(msg, tipo = "success") {
  const t = document.createElement("div");
  t.className = `toast toast-${tipo}`;
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 400);
  }, 3000);
}
 
function setLoading(btn, loading) {
  if (loading) {
    btn.dataset.original = btn.textContent;
    btn.textContent = "Aguarde...";
    btn.disabled = true;
  } else {
    btn.textContent = btn.dataset.original || btn.textContent;
    btn.disabled = false;
  }
}
 
// ─── ROTEAMENTO ─────────────────────────────────────────────────────
 
function navegar(pagina) {
  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));
 
  const pg = document.getElementById(`page-${pagina}`);
  if (pg) pg.classList.add("active");
 
  const nav = document.querySelector(`[data-page="${pagina}"]`);
  if (nav) nav.classList.add("active");
 
  State.paginaAtual = pagina;
 
  // Carregar dados da página
  const loaders = {
    dashboard: carregarDashboard,
    produtos: carregarProdutos,
    clientes: carregarClientes,
    vendas: carregarVendas,
    estoque: carregarEstoque,
  };
  if (loaders[pagina]) loaders[pagina]();
}
 
// ─── AUTH ────────────────────────────────────────────────────────────
 
async function verificarAuth() {
  try {
    const user = await api("GET", "/me");
    State.user = user;
    mostrarApp();
  } catch {
    mostrarLogin();
  }
}
 
function mostrarLogin() {
  document.getElementById("login-screen").style.display = "flex";
  document.getElementById("app-screen").style.display = "none";
}
 
function mostrarApp() {
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app-screen").style.display = "flex";
  document.getElementById("user-name").textContent = State.user.nome;
  navegar("dashboard");
}
 
async function fazerLogin(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-login");
  setLoading(btn, true);
  try {
    const email = document.getElementById("email").value;
    const senha = document.getElementById("senha").value;
    const data = await api("POST", "/login", { email, senha });
    State.user = { nome: data.nome, email: data.email };
    mostrarApp();
  } catch (err) {
    document.getElementById("login-erro").textContent = err.message;
    document.getElementById("login-erro").style.display = "block";
  } finally {
    setLoading(btn, false);
  }
}
 
async function fazerLogout() {
  await api("POST", "/logout");
  State.user = null;
  mostrarLogin();
}
 
// ─── DASHBOARD ───────────────────────────────────────────────────────
 
async function carregarDashboard() {
  try {
    const d = await api("GET", "/dashboard");
    document.getElementById("dash-vendas").textContent = fmt(d.total_vendas);
    document.getElementById("dash-produtos").textContent = d.total_produtos;
    document.getElementById("dash-mais-vendido").textContent =
      d.mais_vendido ? `${d.mais_vendido.nome} (${d.mais_vendido.qtd} un.)` : "—";
    document.getElementById("dash-estoque-baixo").textContent =
      d.estoque_baixo > 0 ? `${d.estoque_baixo} produto(s) em alerta` : "Estoque OK ✓";
    document.getElementById("dash-estoque-baixo").style.color =
      d.estoque_baixo > 0 ? "var(--danger)" : "var(--success)";
  } catch (err) {
    toast("Erro ao carregar dashboard: " + err.message, "error");
  }
}
 
// ─── PRODUTOS ────────────────────────────────────────────────────────
 
let produtos = [];
let produtoEditando = null;
 
async function carregarProdutos(q = "") {
  try {
    produtos = await api("GET", `/produtos?q=${encodeURIComponent(q)}`);
    renderProdutos();
  } catch (err) {
    toast("Erro ao carregar produtos: " + err.message, "error");
  }
}
 
function renderProdutos() {
  const tbody = document.getElementById("tabela-produtos");
  if (!tbody) return;
 
  if (produtos.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Nenhum produto encontrado</td></tr>`;
    return;
  }
 
  tbody.innerHTML = produtos
    .map(
      (p) => `
    <tr class="${p.quantidade <= p.estoque_minimo ? "row-alerta" : ""}">
      <td>${p.nome}</td>
      <td>${fmt(p.preco)}</td>
      <td>
        <span class="badge ${p.quantidade <= p.estoque_minimo ? "badge-danger" : "badge-ok"}">
          ${p.quantidade}
        </span>
      </td>
      <td>${p.categoria}</td>
      <td>${p.estoque_minimo}</td>
      <td class="td-actions">
        <button class="btn-icon btn-edit" onclick="abrirEdicaoProduto(${p.id})">✏️</button>
        <button class="btn-icon btn-del" onclick="excluirProduto(${p.id}, '${p.nome.replace(/'/g,"\\'")}')">🗑️</button>
      </td>
    </tr>
  `
    )
    .join("");
}
 
function abrirModalProduto(produto = null) {
  produtoEditando = produto;
  const modal = document.getElementById("modal-produto");
  const titulo = document.getElementById("modal-produto-titulo");
  titulo.textContent = produto ? "Editar Produto" : "Novo Produto";
 
  document.getElementById("prod-nome").value = produto?.nome || "";
  document.getElementById("prod-preco").value = produto?.preco || "";
  document.getElementById("prod-quantidade").value = produto?.quantidade || "";
  document.getElementById("prod-categoria").value = produto?.categoria || "";
  document.getElementById("prod-estoque-min").value = produto?.estoque_minimo || 5;
 
  modal.classList.add("show");
}
 
function fecharModalProduto() {
  document.getElementById("modal-produto").classList.remove("show");
  produtoEditando = null;
}
 
function abrirEdicaoProduto(id) {
  const p = produtos.find((x) => x.id === id);
  if (p) abrirModalProduto(p);
}
 
async function salvarProduto(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-salvar-produto");
  setLoading(btn, true);
  const dados = {
    nome: document.getElementById("prod-nome").value.trim(),
    preco: parseFloat(document.getElementById("prod-preco").value),
    quantidade: parseInt(document.getElementById("prod-quantidade").value),
    categoria: document.getElementById("prod-categoria").value.trim(),
    estoque_minimo: parseInt(document.getElementById("prod-estoque-min").value) || 5,
  };
  try {
    if (produtoEditando) {
      await api("PUT", `/produtos/${produtoEditando.id}`, dados);
      toast("Produto atualizado com sucesso!");
    } else {
      await api("POST", "/produtos", dados);
      toast("Produto cadastrado com sucesso!");
    }
    fecharModalProduto();
    carregarProdutos();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
}
 
async function excluirProduto(id, nome) {
  if (!confirm(`Excluir o produto "${nome}"?`)) return;
  try {
    await api("DELETE", `/produtos/${id}`);
    toast("Produto excluído.");
    carregarProdutos();
  } catch (err) {
    toast(err.message, "error");
  }
}
 
// ─── CLIENTES ────────────────────────────────────────────────────────
 
let clientes = [];
let clienteEditando = null;
 
async function carregarClientes(q = "") {
  try {
    clientes = await api("GET", `/clientes?q=${encodeURIComponent(q)}`);
    renderClientes();
  } catch (err) {
    toast("Erro ao carregar clientes: " + err.message, "error");
  }
}
 
function renderClientes() {
  const tbody = document.getElementById("tabela-clientes");
  if (!tbody) return;
 
  if (clientes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Nenhum cliente encontrado</td></tr>`;
    return;
  }
 
  tbody.innerHTML = clientes
    .map(
      (c) => `
    <tr>
      <td>${c.nome}</td>
      <td>${c.contato}</td>
      <td>${c.email || "—"}</td>
      <td class="td-actions">
        <button class="btn-icon btn-edit" onclick="abrirEdicaoCliente(${c.id})">✏️</button>
        <button class="btn-icon btn-del" onclick="excluirCliente(${c.id}, '${c.nome.replace(/'/g,"\\'")}')">🗑️</button>
      </td>
    </tr>
  `
    )
    .join("");
}
 
function abrirModalCliente(cliente = null) {
  clienteEditando = cliente;
  document.getElementById("modal-cliente-titulo").textContent =
    cliente ? "Editar Cliente" : "Novo Cliente";
  document.getElementById("cli-nome").value = cliente?.nome || "";
  document.getElementById("cli-contato").value = cliente?.contato || "";
  document.getElementById("cli-email").value = cliente?.email || "";
  document.getElementById("modal-cliente").classList.add("show");
}
 
function fecharModalCliente() {
  document.getElementById("modal-cliente").classList.remove("show");
  clienteEditando = null;
}
 
function abrirEdicaoCliente(id) {
  const c = clientes.find((x) => x.id === id);
  if (c) abrirModalCliente(c);
}
 
async function salvarCliente(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-salvar-cliente");
  setLoading(btn, true);
  const dados = {
    nome: document.getElementById("cli-nome").value.trim(),
    contato: document.getElementById("cli-contato").value.trim(),
    email: document.getElementById("cli-email").value.trim(),
  };
  try {
    if (clienteEditando) {
      await api("PUT", `/clientes/${clienteEditando.id}`, dados);
      toast("Cliente atualizado!");
    } else {
      await api("POST", "/clientes", dados);
      toast("Cliente cadastrado!");
    }
    fecharModalCliente();
    carregarClientes();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
}
 
async function excluirCliente(id, nome) {
  if (!confirm(`Excluir o cliente "${nome}"?`)) return;
  try {
    await api("DELETE", `/clientes/${id}`);
    toast("Cliente excluído.");
    carregarClientes();
  } catch (err) {
    toast(err.message, "error");
  }
}
 
// ─── VENDAS ──────────────────────────────────────────────────────────
 
async function carregarVendas() {
  try {
    // Preencher selects de cliente e produto
    const [cs, ps] = await Promise.all([api("GET", "/clientes"), api("GET", "/produtos")]);
 
    const selCliente = document.getElementById("venda-cliente");
    const selProduto = document.getElementById("venda-produto");
 
    selCliente.innerHTML = `<option value="">Selecione o cliente</option>` +
      cs.map((c) => `<option value="${c.id}">${c.nome}</option>`).join("");
    selProduto.innerHTML = `<option value="">Selecione o produto</option>` +
      ps.map((p) => `<option value="${p.id}" data-preco="${p.preco}" data-estoque="${p.quantidade}">${p.nome} — ${fmt(p.preco)} (${p.quantidade} em estoque)</option>`).join("");
 
    // Histórico
    const vendas = await api("GET", "/vendas");
    renderHistoricoVendas(vendas);
  } catch (err) {
    toast("Erro ao carregar vendas: " + err.message, "error");
  }
}
 
function atualizarResumoVenda() {
  const sel = document.getElementById("venda-produto");
  const opt = sel.options[sel.selectedIndex];
  const qtd = parseInt(document.getElementById("venda-qtd").value) || 0;
  const preco = parseFloat(opt?.dataset?.preco) || 0;
  const total = preco * qtd;
  document.getElementById("venda-total").textContent = total > 0 ? fmt(total) : "—";
}
 
function renderHistoricoVendas(vendas) {
  const tbody = document.getElementById("tabela-vendas");
  if (!tbody) return;
 
  if (vendas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Nenhuma venda registrada</td></tr>`;
    return;
  }
 
  tbody.innerHTML = vendas
    .map(
      (v) => `
    <tr>
      <td>${new Date(v.data_venda).toLocaleString("pt-BR")}</td>
      <td>${v.cliente_nome}</td>
      <td>${v.produto_nome}</td>
      <td>${v.quantidade}</td>
      <td>${fmt(v.preco_unitario)}</td>
      <td><strong>${fmt(v.total)}</strong></td>
    </tr>
  `
    )
    .join("");
}
 
async function registrarVenda(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-registrar-venda");
  setLoading(btn, true);
 
  const dados = {
    cliente_id: parseInt(document.getElementById("venda-cliente").value),
    produto_id: parseInt(document.getElementById("venda-produto").value),
    quantidade: parseInt(document.getElementById("venda-qtd").value),
  };
 
  try {
    const res = await api("POST", "/vendas", dados);
    // Mostrar confirmação
    const c = res.confirmacao;
    document.getElementById("conf-cliente").textContent = c.cliente;
    document.getElementById("conf-produto").textContent = c.produto;
    document.getElementById("conf-qtd").textContent = c.quantidade;
    document.getElementById("conf-unit").textContent = fmt(c.preco_unitario);
    document.getElementById("conf-total").textContent = fmt(c.total);
    document.getElementById("modal-confirmacao").classList.add("show");
    document.getElementById("form-venda").reset();
    document.getElementById("venda-total").textContent = "—";
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
}
 
function fecharConfirmacao() {
  document.getElementById("modal-confirmacao").classList.remove("show");
  carregarVendas();
}
 
// ─── ESTOQUE ─────────────────────────────────────────────────────────
 
async function carregarEstoque() {
  try {
    const itens = await api("GET", "/estoque");
    renderEstoque(itens);
  } catch (err) {
    toast("Erro ao carregar estoque: " + err.message, "error");
  }
}
 
function renderEstoque(itens) {
  const tbody = document.getElementById("tabela-estoque");
  if (!tbody) return;
 
  const alertas = itens.filter((i) => i.alerta);
  const banner = document.getElementById("banner-estoque");
  if (alertas.length > 0) {
    banner.textContent = `⚠️ ${alertas.length} produto(s) com estoque baixo!`;
    banner.style.display = "block";
  } else {
    banner.style.display = "none";
  }
 
  tbody.innerHTML = itens
    .map(
      (i) => `
    <tr class="${i.alerta ? "row-alerta" : ""}">
      <td>${i.nome}</td>
      <td>${i.categoria}</td>
      <td>
        <div class="estoque-bar">
          <div class="estoque-bar-fill ${i.alerta ? "baixo" : "ok"}"
               style="width:${Math.min(100, (i.quantidade / Math.max(i.estoque_minimo * 3, 1)) * 100)}%">
          </div>
        </div>
      </td>
      <td>
        <span class="badge ${i.alerta ? "badge-danger" : "badge-ok"}">${i.quantidade}</span>
      </td>
      <td>${i.estoque_minimo}</td>
      <td>${i.alerta ? "⚠️ Baixo" : "✓ OK"}</td>
    </tr>
  `
    )
    .join("");
}
 
// ─── BUSCA ───────────────────────────────────────────────────────────
 
function buscarProdutos() {
  const q = document.getElementById("busca-produtos").value;
  carregarProdutos(q);
}
 
function buscarClientes() {
  const q = document.getElementById("busca-clientes").value;
  carregarClientes(q);
}
 
async function buscarHistorico() {
  const q = document.getElementById("busca-historico").value.toLowerCase();
  const vendas = await api("GET", "/vendas");
  const filtradas = vendas.filter(
    (v) =>
      v.cliente_nome.toLowerCase().includes(q) ||
      v.produto_nome.toLowerCase().includes(q)
  );
  renderHistoricoVendas(filtradas);
}
 
// ─── INIT ────────────────────────────────────────────────────────────
 
document.addEventListener("DOMContentLoaded", () => {
  // Login
  document.getElementById("form-login")?.addEventListener("submit", fazerLogin);
 
  // Navegação
  document.querySelectorAll("[data-page]").forEach((el) => {
    el.addEventListener("click", () => navegar(el.dataset.page));
  });
 
  // Produtos
  document.getElementById("form-produto")?.addEventListener("submit", salvarProduto);
  document.getElementById("busca-produtos")?.addEventListener("input", (e) =>
    carregarProdutos(e.target.value)
  );
 
  // Clientes
  document.getElementById("form-cliente")?.addEventListener("submit", salvarCliente);
  document.getElementById("busca-clientes")?.addEventListener("input", (e) =>
    carregarClientes(e.target.value)
  );
 
  // Vendas
  document.getElementById("form-venda")?.addEventListener("submit", registrarVenda);
  document.getElementById("venda-produto")?.addEventListener("change", atualizarResumoVenda);
  document.getElementById("venda-qtd")?.addEventListener("input", atualizarResumoVenda);
 
  // Fechar modais com ESC
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      fecharModalProduto();
      fecharModalCliente();
      fecharConfirmacao();
    }
  });
 
  // Verificar autenticação ao carregar
  verificarAuth();
});