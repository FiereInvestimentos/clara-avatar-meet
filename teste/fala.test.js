// Teste local do detector de despedida: node teste/fala.test.js
'use strict';
var assert = require('assert');
var F = require('../fala.js');

var MIN = 60 * 1000;
var falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log('ok   ' + nome); } catch (e) { falhas++; console.log('FALHA ' + nome + ': ' + e.message); }
}
function dispara(texto, ms, parcial) { return F.avaliar(texto, ms, parcial).despedida; }

caso('normaliza acentos e caixa', function () {
  assert.strictEqual(F.normalizar('Até MAIS, Pessoal!'), ' ate mais pessoal ');
});

caso('inequívocas valem desde o início', function () {
  ['Tchau', 'tchau tchau', 'Até mais!', 'ATÉ MAIS pessoal', 'Bom, vamos encerrar então'].forEach(function (t) {
    assert.ok(dispara(t, 5000), t);
  });
});

var depois = 4 * MIN;
caso('frases de encerramento depois de 3 min', function () {
  ['até logo', 'Até a próxima, gente', 'Obrigada a todos', 'obrigado a todos pela presença', 'Valeu, pessoal',
   'bom final de semana', 'Bom fim de semana pra vocês', 'Podemos encerrar?', 'encerramos por aqui',
   'É isso, pessoal', 'falou galera', 'então tá, falou', 'boa noite', 'Obrigado, boa tarde a todos', 'tá bom, bom dia'
  ].forEach(function (t) { assert.ok(dispara(t, depois), t); });
});

caso('saudações e frases fracas ignoradas no começo', function () {
  ['Bom dia', 'boa tarde pessoal', 'Boa noite a todos', 'obrigado a todos por virem', 'até logo mais começamos',
   'é isso pessoal, vamos começar'
  ].forEach(function (t) { assert.ok(!dispara(t, 30 * 1000), t); });
});

caso('falas comuns não disparam', function () {
  ['ele falou que o prazo é sexta', 'bom dia é o nome do produto, vamos ver', 'a gente encerrou o trimestre bem',
   'mais um ponto sobre o orçamento', 'vamos começar', 'obrigado pela pergunta'
  ].forEach(function (t) { assert.ok(!dispara(t, depois), t); });
});

caso('fim de fala só conta em fala final, não parcial', function () {
  assert.ok(!dispara('ele falou', depois, true));
  assert.ok(!dispara('ele disse bom dia', depois, true));
  assert.ok(dispara('tchau', depois, true));
});

caso('não dispara duas vezes em menos de 2 min', function () {
  var ouvir = F.criarDetector(0);
  assert.ok(ouvir('tchau', 10 * MIN).despedida);
  assert.ok(!ouvir('até mais', 10 * MIN + 30000).despedida);
  assert.ok(!ouvir('tchau', 10 * MIN + 119000).despedida);
  assert.ok(ouvir('tchau', 12 * MIN + 1000).despedida);
});

caso('lê mensagens no formato da Recall', function () {
  var novo = { event: 'transcript.data', data: { data: { words: [{ text: 'Tchau' }, { text: 'pessoal' }], participant: { id: 1 } } } };
  assert.deepStrictEqual(F.lerMensagem(JSON.stringify(novo)), { texto: 'Tchau pessoal', parcial: false });
  var parcial = { event: 'transcript.partial_data', data: { data: { words: [{ text: 'ele falou' }] } } };
  assert.deepStrictEqual(F.lerMensagem(JSON.stringify(parcial)), { texto: 'ele falou', parcial: true });
  var antigo = { transcript: { words: [{ text: 'até' }, { text: 'mais' }], is_final: true } };
  assert.deepStrictEqual(F.lerMensagem(JSON.stringify(antigo)), { texto: 'até mais', parcial: false });
  assert.strictEqual(F.lerMensagem('não é json'), null);
  assert.strictEqual(F.lerMensagem('{"event":"x"}'), null);
});

console.log(falhas ? falhas + ' caso(s) falharam' : 'todos os casos passaram');
process.exit(falhas ? 1 : 0);
