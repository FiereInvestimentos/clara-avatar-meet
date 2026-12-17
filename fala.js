// Detecta, numa fala em português, que a reunião está acabando.
// Funciona no navegador (window.ClaraFala) e no Node (module.exports) para o teste local.
(function (raiz) {
  'use strict';

  var CARENCIA_MS = 3 * 60 * 1000;   // antes disso só valem as frases inequívocas
  var INTERVALO_MS = 2 * 60 * 1000;  // não dispara de novo antes disso

  function normalizar(texto) {
    return ' ' + String(texto || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim() + ' ';
  }

  // Inequívocas: valem a qualquer momento.
  var FORTES = [
    /\btchau\b/,
    /\bate mais\b/,
    /\bvamos encerrar\b/
  ];

  // Valem só depois da carência de abertura.
  var FRACAS = [
    /\bate logo\b/,
    /\bate a proxima\b/,
    /\bobrigad[oa]s? a todos\b/,
    /\bobrigad[oa]s? (a )?todo mundo\b/,
    /\bvaleu (pessoal|galera|gente)\b/,
    /\bbom (final|fim) de semana\b/,
    /\bpodemos encerrar\b/,
    /\bencerramos por aqui\b/,
    /\be isso (pessoal|galera|gente)\b/,
    /\bfalou (pessoal|galera|gente)\b/
  ];

  // Só contam no fim da fala (e só em falas finais): "boa noite" ao sair, não ao chegar.
  var NO_FIM = [
    /\b(boa noite|bom dia|boa tarde)( (a todos|pessoal|galera|gente))? $/,
    /\bfalou $/
  ];

  // msAberta: tempo desde que a página abriu. parcial: transcrição ainda em andamento.
  function avaliar(texto, msAberta, parcial) {
    var t = normalizar(texto);
    var i;
    for (i = 0; i < FORTES.length; i++) {
      if (FORTES[i].test(t)) return { despedida: true, motivo: String(FORTES[i]), forte: true };
    }
    if (msAberta < CARENCIA_MS) return { despedida: false, motivo: 'carência de abertura' };
    for (i = 0; i < FRACAS.length; i++) {
      if (FRACAS[i].test(t)) return { despedida: true, motivo: String(FRACAS[i]), forte: false };
    }
    if (!parcial) {
      for (i = 0; i < NO_FIM.length; i++) {
        if (NO_FIM[i].test(t)) return { despedida: true, motivo: String(NO_FIM[i]), forte: false };
      }
    }
    return { despedida: false, motivo: 'sem sinal de encerramento' };
  }

  // Guarda o estado de disparo (intervalo mínimo entre despedidas).
  function criarDetector(abertaEm) {
    var ultimoDisparo = -Infinity;
    return function ouvir(texto, agora, parcial) {
      var r = avaliar(texto, agora - abertaEm, parcial);
      if (r.despedida && agora - ultimoDisparo < INTERVALO_MS) {
        return { despedida: false, motivo: 'disparou há menos de 2 min' };
      }
      if (r.despedida) ultimoDisparo = agora;
      return r;
    };
  }

  // Extrai o texto e se é parcial de uma mensagem do websocket da Recall.
  function lerMensagem(bruto) {
    var msg;
    try { msg = typeof bruto === 'string' ? JSON.parse(bruto) : bruto; } catch (e) { return null; }
    if (!msg || typeof msg !== 'object') return null;
    var evento = String(msg.event || '');
    var corpo = msg.data && msg.data.data ? msg.data.data : (msg.data || msg);
    var palavras = (corpo.transcript && corpo.transcript.words) || corpo.words ||
      (msg.transcript && msg.transcript.words) || null;
    if (!Array.isArray(palavras) || !palavras.length) return null;
    var texto = palavras.map(function (p) { return p && p.text ? p.text : ''; }).join(' ').trim();
    if (!texto) return null;
    var parcial = /partial/.test(evento) ||
      (msg.transcript && msg.transcript.is_final === false) ||
      (corpo.transcript && corpo.transcript.is_final === false) || false;
    return { texto: texto, parcial: !!parcial };
  }

  var api = { normalizar: normalizar, avaliar: avaliar, criarDetector: criarDetector, lerMensagem: lerMensagem,
    CARENCIA_MS: CARENCIA_MS, INTERVALO_MS: INTERVALO_MS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.ClaraFala = api;
})(this);
