/* =========================================================
   CONFIGURAÇÃO DO SUPABASE
   ========================================================= */
const SUPABASE_URL = "https://tzolokxetilunyfzovav.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0HJWnbqDMg1LFwLuhaRLDg_FvEXwxZd";
const { createClient } = supabase;

const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false
  }
});
window.db = db;

let currentUser = null;

(function adicionarFavicon() {
  if (!document.querySelector("link[rel*='icon']")) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/png';
    link.href = 'logo.png'; 
    document.head.appendChild(link);
  }
})();

function $(id) { return document.getElementById(id); }

function go(page) {
  if (page.includes('.html') || page.includes('?')) {
    window.location.href = page;
  } else {
    window.location.href = page + ".html";
  }
}

function toggleSubmenu(submenuId, arrowId) {
  const submenu = document.getElementById(submenuId);
  const arrow = document.getElementById(arrowId);

  if (submenu.style.display === "block") {
    submenu.style.display = "none";
    if (arrow) arrow.textContent = "▼";
  } else {
    document.querySelectorAll('.submenu').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.arrow').forEach(el => el.textContent = '▼');
    submenu.style.display = "block";
    if (arrow) arrow.textContent = "▲";
  }
}

async function loadMenu() {
  const menuDiv = $("menu");
  if (!menuDiv) return;
  
  if (window.menuSistema) {
    const grupos = {};
    window.menuSistema.forEach(item => {
      if (!grupos[item.grupo]) grupos[item.grupo] = [];
      grupos[item.grupo].push(item);
    });

    let menuHtml = `
      <div class="sidebar">
        <div class="logo-area"><h2>⛪ Gestão Igreja</h2></div>
        <nav class="nav">
          <button onclick="go('home')" data-page="home">🏠 Início</button>
    `;

    for (const [nomeGrupo, itens] of Object.entries(grupos)) {
      if (nomeGrupo === 'Geral') continue; 

      const itensPermitidos = itens.filter(i => window.userPermissions.includes(i.link));
      if (itensPermitidos.length === 0) continue;

      menuHtml += `
        <div class="menu-group">
          <button onclick="toggleSubmenu('submenu-${nomeGrupo}', 'arrow-${nomeGrupo}')">
            <span>${itens[0].icone} ${nomeGrupo}</span>
            <span class="arrow" id="arrow-${nomeGrupo}">▼</span>
          </button>
          <div class="submenu" id="submenu-${nomeGrupo}">
      `;
      
      itensPermitidos.forEach(item => {
        menuHtml += `<button onclick="go('${item.link}')" data-page="${item.link}">${item.icone} ${item.nome}</button>`;
      });
      
      menuHtml += `</div></div>`;
    }

    menuHtml += `<div style="flex: 1;"></div><button onclick="logout()" style="color: #dc2626; margin-top: 20px;">🚪 Sair</button></nav></div>`;
    
    menuDiv.innerHTML = menuHtml;

    const page = document.body.dataset.page;
    document.querySelectorAll(".nav button").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.page === page);
    });
  }
}

async function initLogin() {
  const loginForm = $("loginForm");
  if (!loginForm) return;

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;
    const message = $("loginMessage");
    const button = loginForm.querySelector('button[type="submit"]');

    if (button) { button.disabled = true; button.textContent = "Entrando..."; }
    
    const result = await db.auth.signInWithPassword({ email, password });

    if (result.error) {
      if (message) message.innerHTML = '<div class="message error">' + result.error.message + '</div>';
      if (button) { button.disabled = false; button.textContent = "Entrar"; }
      return;
    }

    // REDIRECIONAMENTO PADRONIZADO PARA HOME
    window.location.href = "home.html"; 
  });
}

async function requireAuth() {
  const result = await db.auth.getSession();
  
  if (result.error || !result.data.session) {
    window.location.replace("index.html");
    return false;
  }

  currentUser = result.data.session.user;
  window.currentUser = currentUser;

  try {
    const { data: vinculo } = await db
      .from('gerenciamento_igrejas_usuarios')
      .select('igreja_id, cargo_id')
      .eq('user_id', currentUser.id)
      .single();

    if (vinculo) {
      window.igrejaAtualId = vinculo.igreja_id;
      
      if (vinculo.cargo_id) {
        const { data: cargo } = await db.from('gerenciamento_igrejas_cargos').select('permissoes').eq('id', vinculo.cargo_id).single();
        if (cargo) window.userPermissions = cargo.permissoes || [];
      }

      const { data: menuDb } = await db
        .from('gerenciamento_igrejas_menu')
        .select('*')
        .eq('igreja_id', window.igrejaAtualId)
        .eq('visivel', true)
        .order('ordem');
        
      window.menuSistema = menuDb || [];

    } else {
      window.igrejaAtualId = 2;
      window.userPermissions = ['home'];
      window.menuSistema = [];
    }
  } catch (err) {
    console.error("Erro ao buscar dados:", err);
    window.igrejaAtualId = 2;
    window.userPermissions = ['home'];
    window.menuSistema = [];
  }

  // BLOQUEIO DINÂMICO DE PÁGINAS
  const paginaAtual = document.body.dataset.page;
  
  if (paginaAtual && paginaAtual !== 'login' && paginaAtual !== 'home') {
    if (window.userPermissions && !window.userPermissions.includes(paginaAtual)) {
      alert("Você não tem permissão para acessar esta página.");
      window.location.replace("home.html"); // <-- AQUI ESTAVA O PROBLEMA (mandava para agenda)
      return false;
    }
  }

  const userNameElement = document.getElementById("userName");
  if (userNameElement) userNameElement.textContent = currentUser.email;

  // ADICIONE ESTA LINHA AQUI
  if (document.body.dataset.page !== 'login') {
    iniciarSistemaDeNotificacoes();
  }

  return true;

}

async function logout() {
  await db.auth.signOut();
  window.location.replace("index.html");
}

function injetarBotaoMobile() {
  if (window.innerWidth <= 768) {
    const page = document.body.dataset.page;
    if (page !== 'login' && page !== 'home' && !document.querySelector('.btn-mobile-home')) {
      const btnHome = document.createElement('button');
      btnHome.className = 'btn-mobile-home';
      btnHome.innerHTML = '🏠';
      btnHome.setAttribute('aria-label', 'Voltar ao início');
      btnHome.onclick = () => { window.location.href = 'home.html'; };
      document.body.appendChild(btnHome);
    }
  }
}

// ==========================================
// SISTEMA DE NOTIFICAÇÃO DE ANIVERSARIANTES
// ==========================================

// Pede permissão ao usuário para enviar notificações
async function pedirPermissaoNotificacao() {
  if (!("Notification" in window)) return; // Navegador não suporta
  
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
}

// Verifica quem faz aniversário hoje e dispara a notificação
async function verificarAniversariantesHoje() {
  if (!window.igrejaAtualId || Notification.permission !== "granted") return;

  const hoje = new Date();
  const diaHoje = String(hoje.getDate()).padStart(2, '0');
  const mesHoje = String(hoje.getMonth() + 1).padStart(2, '0');
  
  // Busca membros ativos
  const { data: membros } = await db
    .from('gerenciamento_igrejas_membros')
    .select('nome, sobrenome, data_nascimento')
    .eq('igreja_id', window.igrejaAtualId)
    .eq('ativo', 'Sim');

  if (!membros || membros.length === 0) return;

  // Filtra quem faz aniversário hoje (aceita YYYY-MM-DD e DD/MM/YYYY)
  const aniversariantes = membros.filter(m => {
    if (!m.data_nascimento) return false;
    const data = m.data_nascimento;
    
    // Se estiver no formato YYYY-MM-DD
    if (data.includes('-')) {
      const [ano, mes, dia] = data.split('-');
      return mes === mesHoje && dia === diaHoje;
    }
    // Se estiver no formato DD/MM/YYYY
    if (data.includes('/')) {
      const [dia, mes, ano] = data.split('/');
      return mes.padStart(2, '0') === mesHoje && dia.padStart(2, '0') === diaHoje;
    }
    return false;
  });

  if (aniversariantes.length > 0) {
    const nomes = aniversariantes.map(m => `${m.nome} ${m.sobrenome || ''}`.trim()).join(', ');
    const titulo = aniversariantes.length === 1 ? "🎉 Feliz Aniversário!" : "🎉 Aniversariantes de Hoje!";
    
    // Dispara a notificação nativa do celular/computador
    new Notification(titulo, {
      body: aniversariantes.length === 1 
        ? `Hoje é o aniversário de ${nomes}. Não esqueça de parabenizar!`
        : `Hoje temos ${aniversariantes.length} aniversariantes: ${nomes}`,
      icon: "logo.png", // Certifique-se que a logo.png existe na raiz
      tag: "aniversario-hoje" // Evita que a notificação se repita mil vezes
    });
  }
}

// Chama a verificação de aniversariantes
async function iniciarSistemaDeNotificacoes() {
  await pedirPermissaoNotificacao();
  // Verifica logo ao abrir
  await verificarAniversariantesHoje();
}

document.addEventListener("DOMContentLoaded", async function () {
  const page = document.body.dataset.page;

  if (page === "login" || $("loginForm")) {
    const { data: { session } } = await db.auth.getSession();
    if (session) {
      window.location.href = "home.html";
      return;
    }
    await initLogin();
    return;
  }

  const paginasPublicas = [
    "inscricao_evento", 
    "escala_publica"
  ];

  if (paginasPublicas.includes(page)) {
    return;
  }

  if (page) {
    const auth = await requireAuth();
    
    if (auth) {
      await loadMenu();
      if (page !== "home") {
        injetarBotaoMobile();
      }
    }
    return; 
  }
});