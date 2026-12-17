(function () {
  'use strict';

  var REPOUSO = ['escuta', 'parada'];
  var ACOES = ['cabelo', 'anotacoes', 'cafe', 'tela', 'postura'];
  var ESPECIAIS = ['nome', 'despedida', 'sorriso'];
  var TODAS = REPOUSO.concat(ACOES, ESPECIAIS);
  var INTERVALO_MIN = 20000;
  var INTERVALO_MAX = 60000;
  var LIMITE_CARGA = 15000;
  var LIMITE_PARADO = 4000;

  var params = new URLSearchParams(location.search);
  var debug = params.get('debug') === '1';

  function log() {
    if (debug && window.console) console.log.apply(console, ['[clara]'].concat([].slice.call(arguments)));
  }

  var roupa = window.CLARA_ROUPA || 'marfim';
  var base = 'assets/' + roupa + '/';
  // Muda quando os arquivos de assets/ são substituídos, para não usar cache antigo.
  var versao = '?v=' + (window.CLARA_VERSAO || '2');

  var palco = document.getElementById('palco');
  var poster = document.getElementById('poster');
  poster.src = base + 'base.jpg' + versao;
  palco.style.backgroundImage = 'url("' + base + 'base.jpg' + versao + '")';

  var videos = [document.getElementById('v0'), document.getElementById('v1')];
  videos.forEach(function (v) {
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.loop = false;
    v._geracao = 0;
  });

  var ativo = null;
  var inativo = videos[0];

  var falhas = {};
  var pedidos = [];
  var ultimaAcao = null;
  var ultimoRepouso = 'parada';
  var proximaAcaoEm = Infinity;
  var estado = { roupa: roupa, cena: null, historico: [] };

  function aleatorio(min, max) { return min + Math.random() * (max - min); }

  function disponiveis(lista, excluir) {
    var ok = lista.filter(function (n) { return n !== excluir && (falhas[n] || 0) < 3; });
    if (ok.length) return ok;
    ok = lista.filter(function (n) { return n !== excluir; });
    return ok.length ? ok : lista.slice();
  }

  function sortear(lista) { return lista[Math.floor(Math.random() * lista.length)]; }

  // Decide a cena que entra quando a atual terminar (fimPrevisto em ms, relógio local).
  function escolher(fimPrevisto, atual) {
    if (pedidos.length) return pedidos.shift();
    var ehAcao = ACOES.indexOf(atual) >= 0;
    if (!ehAcao && fimPrevisto >= proximaAcaoEm) {
      return sortear(disponiveis(ACOES, ultimaAcao));
    }
    var repouso = ultimoRepouso === 'escuta' ? 'parada' : 'escuta';
    // Evita que a escuta (28 s) estoure muito o momento da próxima ação.
    if (repouso === 'escuta' && proximaAcaoEm - fimPrevisto < 15000) repouso = 'parada';
    if ((falhas[repouso] || 0) >= 3) repouso = disponiveis(REPOUSO)[0];
    return repouso;
  }

  function alternativa(nome) {
    if (ACOES.indexOf(nome) >= 0) return sortear(disponiveis(ACOES, nome));
    if (REPOUSO.indexOf(nome) >= 0) return sortear(disponiveis(REPOUSO, nome));
    return sortear(disponiveis(REPOUSO));
  }

  // Carrega a cena no elemento e resolve quando o primeiro quadro estiver decodificado.
  function preparar(v, nome) {
    var geracao = ++v._geracao;
    return new Promise(function (resolve, reject) {
      var terminado = false;
      var timer = setTimeout(function () { falhar(new Error('tempo esgotado')); }, LIMITE_CARGA);
      function limpar() {
        terminado = true;
        clearTimeout(timer);
        v.removeEventListener('loadeddata', aoCarregar);
        v.removeEventListener('seeked', pronto);
        v.removeEventListener('error', aoErro);
      }
      function falhar(err) {
        if (terminado) return;
        limpar();
        reject(err);
      }
      function pronto() {
        if (terminado) return;
        if (geracao !== v._geracao) { limpar(); reject(new Error('substituída')); return; }
        limpar();
        resolve({ v: v, nome: nome, dur: isFinite(v.duration) ? v.duration : 6 });
      }
      function aoCarregar() {
        if (v.currentTime > 0.001) { v.currentTime = 0; return; } // espera 'seeked'
        pronto();
      }
      function aoErro() { falhar(new Error('erro de mídia ' + (v.error && v.error.code))); }
      v.addEventListener('loadeddata', aoCarregar);
      v.addEventListener('seeked', pronto);
      v.addEventListener('error', aoErro);
      try { v.pause(); } catch (e) {}
      v.src = base + nome + '.mp4' + versao;
      v.load();
    });
  }

  // Tenta preparar a cena; se falhar, tenta alternativas. Resolve null se nada carregar.
  function prepararComAlternativas(v, nome) {
    var tentativas = 0;
    function tentar(n) {
      return preparar(v, n).catch(function (err) {
        if (err && err.message === 'substituída') throw err;
        falhas[n] = (falhas[n] || 0) + 1;
        log('falha ao carregar', n, err && err.message);
        if (++tentativas >= 4) return null;
        return tentar(alternativa(n));
      });
    }
    return tentar(nome);
  }

  function esperarQuadro(v) {
    return new Promise(function (resolve) {
      var feito = false;
      function ok() { if (!feito) { feito = true; resolve(); } }
      if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(ok);
      else v.addEventListener('timeupdate', ok, { once: true });
      setTimeout(ok, 300);
    });
  }

  function tocarComInsistencia(v) {
    var p;
    try { p = v.play(); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).catch(function () {
      return new Promise(function (resolve) {
        var t = setInterval(function () {
          v.muted = true;
          Promise.resolve(v.play()).then(function () { clearInterval(t); resolve(); }, function () {});
        }, 1000);
      });
    });
  }

  // Inicia a cena pronta e só então troca a visibilidade.
  function entrar(prep) {
    var v = prep.v;
    return tocarComInsistencia(v).then(function () { return esperarQuadro(v); }).then(function () {
      var antigo = ativo;
      v.classList.add('ativo');
      if (antigo && antigo !== v) {
        antigo.classList.remove('ativo');
        try { antigo.pause(); } catch (e) {}
      }
      ativo = v;
      inativo = videos[0] === v ? videos[1] : videos[0];
      registrar(prep);
    });
  }

  function registrar(prep) {
    var agora = Date.now();
    var nome = prep.nome;
    if (ACOES.indexOf(nome) >= 0) {
      ultimaAcao = nome;
      proximaAcaoEm = agora + prep.dur * 1000 + aleatorio(INTERVALO_MIN, INTERVALO_MAX);
    } else {
      if (REPOUSO.indexOf(nome) >= 0) ultimoRepouso = nome;
      if (proximaAcaoEm === Infinity) {
        proximaAcaoEm = agora + prep.dur * 1000 + aleatorio(INTERVALO_MIN, INTERVALO_MAX);
      }
    }
    estado.cena = nome;
    estado.historico.push({ cena: nome, t: agora });
    if (estado.historico.length > 50) estado.historico.shift();
    document.documentElement.setAttribute('data-cena', nome);
    log('cena', nome, 'próxima ação em', Math.round((proximaAcaoEm - agora) / 1000) + ' s');
  }

  // Resolve quando a cena ativa termina; vigia travamentos.
  function esperarFim(v) {
    return new Promise(function (resolve) {
      var ultimoT = -1;
      var paradoDesde = Date.now();
      var feito = false;
      function fim() {
        if (feito) return;
        feito = true;
        clearInterval(vigia);
        v.removeEventListener('ended', fim);
        v.removeEventListener('error', fim);
        resolve();
      }
      v.addEventListener('ended', fim);
      v.addEventListener('error', fim);
      var vigia = setInterval(function () {
        if (v.ended) return fim();
        if (v.currentTime !== ultimoT) {
          ultimoT = v.currentTime;
          paradoDesde = Date.now();
          return;
        }
        var parado = Date.now() - paradoDesde;
        if (parado > LIMITE_PARADO) {
          log('travou', estado.cena);
          if (isFinite(v.duration) && v.duration - v.currentTime < 0.3) return fim();
          if (parado > LIMITE_PARADO * 2) return fim();
          if (v.paused) Promise.resolve(v.play()).catch(function () {});
        }
      }, 500);
    });
  }

  var seguinte = null;

  function planejar(nomeAtual, durAtual) {
    var fimPrevisto = Date.now() + durAtual * 1000;
    var nome = escolher(fimPrevisto, nomeAtual);
    seguinte = { nome: nome, promessa: prepararComAlternativas(inativo, nome) };
    seguinte.promessa.catch(function () {});
  }

  function replanejar() {
    if (!ativo || !pedidos.length) return;
    var nome = pedidos.shift();
    seguinte = { nome: nome, promessa: prepararComAlternativas(inativo, nome) };
    seguinte.promessa.catch(function () {});
  }

  function aguardarSeguinte() {
    var atual = seguinte;
    return atual.promessa.then(function (prep) {
      return atual === seguinte ? prep : aguardarSeguinte();
    }, function () {
      return atual === seguinte ? null : aguardarSeguinte();
    });
  }

  function rodar(prep) {
    entrar(prep).then(function () {
      var atual = prep;
      planejar(atual.nome, atual.dur);
      return esperarFim(atual.v).then(aguardarSeguinte).then(function (proxima) {
        if (proxima) return proxima;
        // Nada carregou: repete a cena atual (começa e termina na mesma pose).
        log('repetindo', atual.nome);
        atual.v.currentTime = 0;
        return { v: atual.v, nome: atual.nome, dur: atual.dur, repetir: true };
      });
    }).then(function (proxima) {
      if (proxima.repetir) {
        // O elemento já está visível; só volta a tocar.
        return tocarComInsistencia(proxima.v).then(function () { registrar(proxima); return proxima; })
          .then(function (p) { return continuarRepetida(p); });
      }
      rodar(proxima);
    }).catch(function (err) {
      log('erro no ciclo', err);
      setTimeout(iniciar, 1000);
    });
  }

  function continuarRepetida(prep) {
    planejar(prep.nome, prep.dur);
    esperarFim(prep.v).then(aguardarSeguinte).then(function (proxima) {
      if (proxima) return rodar(proxima);
      prep.v.currentTime = 0;
      tocarComInsistencia(prep.v).then(function () { registrar(prep); continuarRepetida(prep); });
    });
  }

  function iniciar() {
    var cena = (params.get('cena') || '').toLowerCase();
    var primeira = TODAS.indexOf(cena) >= 0 ? cena : 'sorriso';
    if (ativo) inativo = videos[0] === ativo ? videos[1] : videos[0];
    prepararComAlternativas(inativo, primeira).then(function (prep) {
      if (prep) rodar(prep);
      else setTimeout(iniciar, 3000);
    }, function () { setTimeout(iniciar, 3000); });
  }

  function pedir(nome) {
    nome = String(nome || '').toLowerCase();
    if (TODAS.indexOf(nome) < 0) return false;
    pedidos.push(nome);
    replanejar();
    return true;
  }

  window.addEventListener('hashchange', function () {
    var m = /cena=([a-z]+)/.exec(location.hash);
    if (m) pedir(m[1]);
  });

  window.clara = { cena: pedir, estado: estado };

  // Transcrição ao vivo do bot da Recall: toca a despedida quando a reunião está acabando.
  var URL_TRANSCRICAO = 'wss://meeting-data.bot.recall.ai/api/v1/transcript';
  var RECONEXAO_MS = 10000;
  var abertaEm = Date.now();
  // Só para teste: ?debug=1&aberta=200 finge que a página abriu há 200 s.
  if (debug && +params.get('aberta') > 0) abertaEm -= +params.get('aberta') * 1000;
  var Fala = window.ClaraFala;
  var detector = Fala ? Fala.criarDetector(abertaEm) : null;
  estado.falas = [];

  function ouvir(texto, parcial) {
    if (!detector) return null;
    var r = detector(texto, Date.now(), !!parcial);
    if (debug || r.despedida) {
      estado.falas.push({ texto: String(texto), parcial: !!parcial, despedida: r.despedida, motivo: r.motivo, t: Date.now() });
      if (estado.falas.length > 30) estado.falas.shift();
    }
    if (r.despedida) {
      log('despedida pela fala', JSON.stringify(texto), r.motivo);
      pedir('despedida');
    }
    return r;
  }

  function conectarTranscricao() {
    if (!detector || typeof WebSocket !== 'function') return;
    var ws;
    var agendado = false;
    function reconectar() {
      if (agendado) return;
      agendado = true;
      setTimeout(conectarTranscricao, RECONEXAO_MS);
    }
    try {
      ws = new WebSocket(URL_TRANSCRICAO);
    } catch (e) {
      reconectar();
      return;
    }
    ws.onopen = function () { log('transcrição conectada'); };
    ws.onmessage = function (ev) {
      try {
        var m = Fala.lerMensagem(ev.data);
        if (m) ouvir(m.texto, m.parcial);
      } catch (e) { log('mensagem ignorada', e); }
    };
    ws.onerror = function () {};
    ws.onclose = function () { reconectar(); };
  }

  if (debug) {
    window.clara.ouvir = function (texto, parcial) { return ouvir(texto, parcial); };
  }

  iniciar();
  // Desligado por padrão: a transcrição da Recall em português chega com minutos de atraso.
  if (params.get('ouvir') === '1') conectarTranscricao();
})();
