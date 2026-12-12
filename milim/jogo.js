/*
  O DESAFIO JOGADO NO NAVEGADOR (10/12/2026).

  Quem recebe o link e ainda nao tem o Milim joga a palavra do amigo aqui
  mesmo, na pagina, e no fim ve o convite para baixar o jogo. Quem ja tem o
  jogo continua com o botao ABRIR NO MILIM, em cima da grade.

  O arquivo tem duas partes:

    1. A REGRA, copiada do jogo (Assets/Scripts/Nucleo). Ler o codigo
       (CodigoDeDesafio.Ler), arrumar a palavra (Palavras.Arrumar), pintar as
       casas (MotorDeJogo.Avaliar), conferir se o palpite existe
       (BancoDePalavras.Contem) e se o desafio pode abrir (Desafio.Conferir:
       a palavra do dia e a da semana valem uma chance so, e se jogam no
       aplicativo). Mudou a regra no jogo, muda aqui tambem - os testes em
       Node comparam as duas.

    2. A TELA: a grade, o teclado e o quadro do fim. So roda no navegador.

  As palavras ficam em palavras/<lingua>.txt, uma por linha, e so a da lingua
  do desafio e baixada. Elas saem das listas do jogo (Assets/Resources) pelo
  script fazer_listas.js - E PRECISAM SER REFEITAS A CADA LISTA NOVA: com a
  lista velha, a pagina calcula outra palavra do dia. Se a lista nao chega
  (sem internet, por exemplo), a pagina fica como era, sem a grade: sem ela
  nao da para saber se o desafio e a palavra do dia.

  Nada e mandado para fora. O unico arquivo guardado e o andamento da
  partida no proprio aparelho (localStorage), para quem recarregar a pagina
  nao perder o que ja jogou.
*/
(function () {
  'use strict';

  // ======================= 1. A REGRA (igual a do jogo) =======================

  // Palavras.Arrumar: cada letra acentuada vira a letra simples da mesma
  // posicao. O Ñ fica (no espanhol ele e uma letra).
  var COM_ACENTO = 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçñŞşĞğİı';
  var SEM_ACENTO = 'AAAAAAAAAAEEEEEEEEIIIIIIIIOOOOOOOOOOUUUUUUUUCCÑSSGGII';
  var ENHE = 'Ñ';

  var TAMANHO = 5;           // BancoDePalavras.TamanhosDisponiveis: so 5 letras
  var TENTATIVAS = 6;        // MotorDeJogo.TentativasPadrao
  var CHAVE = 7;             // CodigoDeDesafio.Chave
  var PREFIXO = 'MILIM-';

  // Os estados de uma letra (EstadoLetra).
  var NAO_USADA = 0, AUSENTE = 1, PRESENTE = 2, CORRETA = 3;

  function arrumar(texto) {
    if (!texto) return '';
    texto = String(texto).trim();
    var saida = '';
    for (var i = 0; i < texto.length; i++) {
      var bruto = texto.charAt(i);
      var posicao = COM_ACENTO.indexOf(bruto);
      if (posicao >= 0) { saida += SEM_ACENTO.charAt(posicao); continue; }
      // O C# faz maiuscula letra por letra e nunca muda o tamanho: o ß
      // continua ß (no JavaScript ele viraria SS).
      var maiuscula = bruto.toUpperCase();
      saida += maiuscula.length === 1 ? maiuscula : bruto;
    }
    return saida;
  }

  function ehLetra(letra) {
    return (letra >= 'A' && letra <= 'Z') || letra === ENHE;
  }

  function soTemLetras(texto) {
    if (!texto) return false;
    for (var i = 0; i < texto.length; i++) if (!ehLetra(texto.charAt(i))) return false;
    return true;
  }

  // CodigoDeDesafio.Ler: devolve a palavra do codigo, ou '' se ele nao vale.
  function lerCodigo(codigo) {
    var limpo = arrumar(codigo).replace(/ /g, '');
    if (limpo.indexOf(PREFIXO) === 0) limpo = limpo.substring(PREFIXO.length);
    limpo = limpo.replace(/-/g, '');

    // O numero do fim (so as palavras com Ñ tem): as casas dele.
    var casasDoEnhe = 0;
    var fimDasLetras = limpo.length;
    while (fimDasLetras > 0 && /[0-9]/.test(limpo.charAt(fimDasLetras - 1))) fimDasLetras--;
    if (fimDasLetras < limpo.length) {
      var numero = limpo.substring(fimDasLetras);
      if (numero.length > 3 || numero.charAt(0) === '0') return '';
      casasDoEnhe = parseInt(numero, 10);
      limpo = limpo.substring(0, fimDasLetras);
    }

    if (!soTemLetras(limpo) || limpo.indexOf(ENHE) >= 0) return '';

    // As letras da palavra mais a letra de conferencia.
    var tamanhoDaPalavra = limpo.length - 1;
    if (tamanhoDaPalavra < 3) return '';

    var palavra = [];
    var soma = 0;
    for (var i = 0; i < tamanhoDaPalavra; i++) {
      var trocado = limpo.charCodeAt(i) - 65;
      var indice = ((trocado - CHAVE * (i + 1)) % 26 + 26) % 26;
      soma += indice * (i + 1);
      palavra.push(String.fromCharCode(65 + indice));
    }

    if (limpo.charAt(tamanhoDaPalavra) !== String.fromCharCode(65 + (soma % 26))) return '';

    // Cada casa marcada tem de ser um N, e nenhuma pode passar da palavra.
    // (O << do JavaScript e o do C# fazem a mesma conta, ate nas pontas.)
    if (casasDoEnhe >= (1 << tamanhoDaPalavra)) return '';
    for (var j = 0; j < tamanhoDaPalavra; j++) {
      if ((casasDoEnhe & (1 << j)) === 0) continue;
      if (palavra[j] !== 'N') return '';
      palavra[j] = ENHE;
    }
    return palavra.join('');
  }

  // MotorDeJogo.Avaliar: cada letra da resposta so pinta UMA casa. Primeiro
  // os verdes, depois os amarelos enquanto sobrar letra livre.
  function avaliar(resposta, palpite) {
    resposta = arrumar(resposta);
    palpite = arrumar(palpite);
    var tamanho = resposta.length;
    var estados = [];
    var sobrando = {};
    var i, letra;
    for (i = 0; i < tamanho; i++) {
      letra = resposta.charAt(i);
      sobrando[letra] = (sobrando[letra] || 0) + 1;
      estados.push(NAO_USADA);
    }
    for (i = 0; i < tamanho && i < palpite.length; i++) {
      if (palpite.charAt(i) !== resposta.charAt(i)) continue;
      estados[i] = CORRETA;
      sobrando[palpite.charAt(i)]--;
    }
    for (i = 0; i < tamanho; i++) {
      if (estados[i] === CORRETA) continue;
      letra = i < palpite.length ? palpite.charAt(i) : ' ';
      if (sobrando[letra] > 0) { estados[i] = PRESENTE; sobrando[letra]--; }
      else estados[i] = AUSENTE;
    }
    return estados;
  }

  // ---------- as datas, contadas em dias desde 01/01/2020 ----------

  var DIA_ZERO = Date.UTC(2020, 0, 1);

  /** O dia (local) de uma data, como o DateTime.Now.Date do jogo. */
  function numeroDoDia(data) {
    return Math.round((Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) - DIA_ZERO) / 86400000);
  }

  function numeroDoTexto(texto) {
    var partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto || '');
    if (!partes) return null;
    var data = new Date(Date.UTC(+partes[1], +partes[2] - 1, +partes[3]));
    // Data impossivel (2026-02-30) nao vale, como no TryParseExact do C#.
    if (data.getUTCMonth() !== +partes[2] - 1 || data.getUTCDate() !== +partes[3]) return null;
    return Math.round((data.getTime() - DIA_ZERO) / 86400000);
  }

  /** A segunda-feira da semana (01/01/2020 foi uma quarta). */
  function segundaDaSemana(dia) {
    var diaDaSemana = ((3 + dia) % 7 + 7) % 7;       // 0 = domingo, como o DayOfWeek
    return dia - (diaDaSemana + 6) % 7;
  }

  // ---------- o banco de palavras (palavras/<lingua>.txt) ----------
  //
  // O arquivo, feito pelo fazer_listas.js a partir das listas do jogo:
  //   @m 2026-12-25 FELIZ+NATAL 2026-11-17   palavra marcada (data, palavras, valendo desde)
  //   @r                                      daqui para baixo, as respostas, na ordem do jogo
  //   @a                                      daqui para baixo, o resto do dicionario
  //   AVIAO AVIÃO                             a palavra e, se mudar, a grafia com acento
  // Linhas com # sao comentario.

  function lerBanco(texto, lingua) {
    var banco = {
      respostas: [], aceitas: {}, acentos: {}, marcadas: {}, reservadas: {}, temReservadas: false,
      lingua: lingua || ''
    };
    var parte = '';
    var linhas = String(texto || '').split('\n');
    for (var i = 0; i < linhas.length; i++) {
      var linha = linhas[i].trim();
      if (!linha || linha.charAt(0) === '#') continue;
      if (linha === '@r' || linha === '@a') { parte = linha; continue; }
      var pedacos = linha.split(/\s+/);
      if (pedacos[0] === '@m') {
        var data = numeroDoTexto(pedacos[1]);
        var desde = numeroDoTexto(pedacos[3]);
        if (data === null || desde === null || !pedacos[2]) continue;
        var doDia = pedacos[2].split('+');
        banco.marcadas[data] = doDia;
        for (var k = 0; k < doDia.length; k++) {
          var jaTinha = banco.reservadas[doDia[k]];
          if (jaTinha === undefined || desde < jaTinha) banco.reservadas[doDia[k]] = desde;
          banco.temReservadas = true;
        }
        continue;
      }
      var palavra = pedacos[0];
      if (palavra.length !== TAMANHO || !soTemLetras(palavra)) continue;
      banco.aceitas[palavra] = true;
      if (pedacos[1] && pedacos[1].length === palavra.length) banco.acentos[palavra] = pedacos[1];
      if (parte === '@r') banco.respostas.push(palavra);
    }
    return banco;
  }

  /**
   * BancoDePalavras.Contem. Sem banco (a lista nao chegou), vale qualquer
   * palavra de 5 letras.
   */
  function contem(banco, palavra) {
    var limpa = arrumar(palavra);
    if (!banco) return limpa.length === TAMANHO && soTemLetras(limpa);
    return banco.aceitas[limpa] === true;
  }

  /** Acentos.Por: a palavra com acento, para a grade (o ingles nao tem). */
  function comAcento(banco, lingua, palavra) {
    var limpa = arrumar(palavra);
    if (lingua === 'en' || !banco) return limpa;
    return banco.acentos[limpa] || limpa;
  }

  function reservada(banco, palavra, dia) {
    var desde = banco.reservadas[palavra];
    return desde !== undefined && dia >= desde;
  }

  /**
   * BancoDePalavras.CorteDoEspanhol (01/01/2027, contado desde 01/01/2020):
   * dali em diante a palavra do dia em espanhol sai de uma ordem embaralhada
   * fixa, a mesma do jogo (7.4).
   */
  var CORTE_DO_ESPANHOL = 2557;
  var ordensEmbaralhadas = {};

  /** BancoDePalavras.PosicaoEmbaralhada: o mesmo xorshift de 32 bits do jogo. */
  function posicaoEmbaralhada(diaDaOrdem, tamanho, quantas) {
    if (quantas <= 0) return 0;
    var chave = tamanho + ':' + quantas;
    var ordem = ordensEmbaralhadas[chave];
    if (!ordem) {
      ordem = [];
      for (var i = 0; i < quantas; i++) ordem.push(i);
      var estado = (0x9E3779B9 ^ (tamanho * 7919)) >>> 0;
      for (var k = quantas - 1; k > 0; k--) {
        estado = (estado ^ (estado << 13)) >>> 0;
        estado = (estado ^ (estado >>> 17)) >>> 0;
        estado = (estado ^ (estado << 5)) >>> 0;
        var j = estado % (k + 1);
        var troca = ordem[k]; ordem[k] = ordem[j]; ordem[j] = troca;
      }
      ordensEmbaralhadas[chave] = ordem;
    }
    var volta = diaDaOrdem % quantas;
    if (volta < 0) volta += quantas;
    return ordem[volta];
  }

  /** BancoDePalavras.PalavraDoDia, com o dia contado desde 01/01/2020. */
  function palavraDoDia(banco, dia, contaAntiga) {
    var lista = banco.respostas;
    if (!lista.length) return '';
    var marcada = banco.marcadas[dia];
    if (marcada) return marcada[0];

    // O mesmo embaralhador do jogo. A conta cabe com folga no numero do
    // JavaScript (exato ate 2^53) por milhares de anos.
    var posicao = Math.abs(dia * 2654435761 + TAMANHO * 7919) % lista.length;
    var embaralhada = !contaAntiga && banco.lingua === 'es' && dia >= CORTE_DO_ESPANHOL;
    if (embaralhada) posicao = posicaoEmbaralhada(dia - CORTE_DO_ESPANHOL, TAMANHO, lista.length);

    if (banco.temReservadas) {
      for (var andou = 0; andou < lista.length; andou++) {
        // Na ordem embaralhada anda nela (BancoDePalavras.PalavraDoDia).
        var candidata = embaralhada
          ? lista[posicaoEmbaralhada(dia - CORTE_DO_ESPANHOL + andou, TAMANHO, lista.length)]
          : lista[(posicao + andou) % lista.length];
        if (!reservada(banco, candidata, dia)) return candidata;
      }
    }
    return lista[posicao];
  }

  function palavrasDoDia(banco, dia, contaAntiga) {
    var primeira = palavraDoDia(banco, dia, contaAntiga);
    if (!primeira) return [];
    return banco.marcadas[dia] || [primeira];
  }

  /** BancoDePalavras.PalavraDaSemana. */
  function palavraDaSemana(banco, dia) {
    var lista = banco.respostas;
    if (!lista.length) return '';
    var segunda = segundaDaSemana(dia);
    var semanas = segunda < 0 ? Math.ceil(segunda / 7) : Math.floor(segunda / 7);   // divisao do C#
    var posicao = Math.abs(semanas * 40503 + TAMANHO * 104729 + 1013904223) % lista.length;

    // As palavras do dia de 30 dias antes ate 30 dias depois da semana
    // (EhDeAlgumDiaDaSemana, FolgaDaSemana = 30).
    // Semana que comecou antes do corte do espanhol: pela conta antiga.
    var contaAntiga = segunda < CORTE_DO_ESPANHOL;
    var vizinhas = {};
    for (var passo = -30; passo < 7 + 30; passo++) {
      var doDia = palavrasDoDia(banco, segunda + passo, contaAntiga);
      for (var k = 0; k < doDia.length; k++) vizinhas[doDia[k]] = true;
    }

    for (var andou = 0; andou < lista.length; andou++) {
      var candidata = lista[(posicao + andou) % lista.length];
      if (!vizinhas[candidata] && !reservada(banco, candidata, segunda)) return candidata;
    }
    return lista[posicao];
  }

  /** BancoDePalavras.GuardadaParaUmDia: marcada para hoje ou um dia que vem. */
  function guardadaParaUmDia(banco, palavra, hoje) {
    for (var data in banco.marcadas) {
      if (+data >= hoje && banco.marcadas[data].indexOf(palavra) >= 0) return true;
    }
    return false;
  }

  /**
   * Desafio.Conferir, do ponto de vista de quem esta no navegador:
   * 'pode' (joga aqui), 'naoVale', 'dia', 'semana' ou 'guardada'. A do dia
   * e a da semana nao abrem aqui: elas valem uma chance so no jogo, e a
   * pagina viraria um jeito de descobrir a resposta antes de jogar la.
   */
  function conferir(banco, palavra, hoje) {
    var arrumada = arrumar(palavra);
    if (!arrumada || !contem(banco, arrumada)) return 'naoVale';
    if (!banco) return 'pode';
    if (palavrasDoDia(banco, hoje).indexOf(arrumada) >= 0) return 'dia';
    if (palavraDaSemana(banco, hoje) === arrumada) return 'semana';
    if (guardadaParaUmDia(banco, arrumada, hoje)) return 'guardada';
    return 'pode';
  }

  // ---------- a partida (MotorDeJogo, sem as dicas) ----------

  function Partida(resposta, banco, lingua) {
    this.resposta = arrumar(resposta);
    this.banco = banco || null;
    this.lingua = lingua || '';
    this.maximo = TENTATIVAS;
    this.tentativas = [];
    this.teclado = {};
    this.venceu = false;
    this.linha = [];
    this.posicao = 0;
    for (var i = 0; i < this.resposta.length; i++) this.linha.push(' ');
  }

  Partida.prototype.terminou = function () {
    return this.venceu || this.tentativas.length >= this.maximo;
  };

  Partida.prototype.rascunho = function () { return this.linha.join(''); };

  Partida.prototype.digitar = function (letra) {
    if (this.terminou() || this.posicao >= this.resposta.length) return false;
    var arrumada = arrumar(letra);
    if (!arrumada) return false;
    var limpa = arrumada.charAt(0);
    // O Ñ so e letra no espanhol; nas outras linguas volta a ser N.
    if (limpa === ENHE && this.lingua !== 'es') limpa = 'N';
    if (!ehLetra(limpa)) return false;
    this.linha[this.posicao] = limpa;
    this.posicao++;
    return true;
  };

  Partida.prototype.apagar = function () {
    if (this.terminou()) return false;
    var alvo = this.posicao - 1;
    if (alvo < 0 || this.linha[alvo] === ' ') return false;
    this.linha[alvo] = ' ';
    this.posicao = alvo;
    return true;
  };

  /**
   * Envia a linha. Devolve { aceita, aviso, estados }; o aviso e uma chave
   * ('acabou', 'faltam', 'fora', 'repetida') que a tela traduz.
   */
  Partida.prototype.enviar = function () {
    if (this.terminou()) return { aceita: false, aviso: 'acabou' };
    var palpite = this.rascunho();
    if (palpite.indexOf(' ') >= 0) return { aceita: false, aviso: 'faltam' };
    // A propria resposta sempre vale.
    if (palpite !== this.resposta && !contem(this.banco, palpite)) return { aceita: false, aviso: 'fora' };
    for (var i = 0; i < this.tentativas.length; i++) {
      if (this.tentativas[i].palavra === palpite) return { aceita: false, aviso: 'repetida' };
    }

    var estados = avaliar(this.resposta, palpite);
    this.tentativas.push({ palavra: palpite, estados: estados });
    for (var j = 0; j < palpite.length; j++) {
      var letra = palpite.charAt(j);
      // Verde nunca volta para amarelo, amarelo nunca volta para fosco.
      if (estados[j] > (this.teclado[letra] || NAO_USADA)) this.teclado[letra] = estados[j];
    }
    for (var k = 0; k < this.linha.length; k++) this.linha[k] = ' ';
    this.posicao = 0;
    if (palpite === this.resposta) this.venceu = true;
    return { aceita: true, estados: estados };
  };

  // ---------- o texto para compartilhar (TextoDoResultado) ----------

  var QUADRADO = {};
  QUADRADO[CORRETA] = '🟩';    // verde
  QUADRADO[PRESENTE] = '🟨';   // amarelo
  QUADRADO[AUSENTE] = '⬛';          // fosco

  function linhaEmQuadrados(estados) {
    var linha = '';
    for (var i = 0; i < estados.length; i++) linha += QUADRADO[estados[i]] || QUADRADO[AUSENTE];
    return linha;
  }

  // O titulo e o placar sao as frases do jogo (milim_textos_*.txt); o
  // convite antes do link da loja e so da pagina.
  var FRASES_DO_RESULTADO = {
    '': { titulo: 'Milim - Desafio de um amigo - {1} letras', acertei: 'acertei em {0}/{1}', errei: 'não acertei (X/{0})',
          convite: 'Jogue o Milim você também:' },
    en: { titulo: "Milim - A friend's challenge - {1} letters", acertei: 'got it in {0}/{1}', errei: "didn't get it (X/{0})",
          convite: 'Play Milim too:' },
    es: { titulo: 'Milim - Reto de un amigo - {1} letras', acertei: 'acerté en {0}/{1}', errei: 'no acerté (X/{0})',
          convite: 'Juega Milim tú también:' },
    tr: { titulo: 'Milim - Arkadaştan meydan okuma - {1} harf', acertei: '{0}/{1} tahminde bildim', errei: 'bilemedim (X/{0})',
          convite: 'Sen de Milim oyna:' },
    zh: { titulo: 'Milim - 好友挑战 - {1} 个字母', acertei: '{0}/{1} 次猜中', errei: '没猜中（X/{0}）',
          convite: '你也来玩 Milim：' }
  };

  // A pagina do Milim que manda cada um para a sua loja (Play ou App Store).
  var LINK_PARA_OS_DOIS = 'https://lippestudios.com/milim';

  function preencher(frase, a, b) {
    return frase.replace('{0}', a).replace('{1}', b);
  }

  /**
   * O texto do fim, como o do jogo: o nome da partida, o placar e os
   * quadradinhos. Sem as letras (nao estraga a surpresa de ninguem) e, no
   * lugar do link do desafio, o link da loja.
   */
  function textoDoResultado(partida, lingua, linkDaLoja) {
    var frases = FRASES_DO_RESULTADO[lingua] || FRASES_DO_RESULTADO[''];
    var texto = preencher(frases.titulo, '', partida.resposta.length) + '\n';
    texto += partida.venceu
      ? preencher(frases.acertei, partida.tentativas.length, partida.maximo)
      : preencher(frases.errei, partida.maximo, '');
    texto += '\n\n';
    for (var i = 0; i < partida.tentativas.length; i++) texto += linhaEmQuadrados(partida.tentativas[i].estados) + '\n';
    if (linkDaLoja) texto += '\n' + frases.convite + '\n' + linkDaLoja;
    return texto;
  }

  var Regra = {
    arrumar: arrumar, soTemLetras: soTemLetras, lerCodigo: lerCodigo, avaliar: avaliar,
    lerBanco: lerBanco, contem: contem, comAcento: comAcento, conferir: conferir,
    palavraDoDia: palavraDoDia, palavrasDoDia: palavrasDoDia, palavraDaSemana: palavraDaSemana,
    guardadaParaUmDia: guardadaParaUmDia, numeroDoDia: numeroDoDia, numeroDoTexto: numeroDoTexto,
    segundaDaSemana: segundaDaSemana, Partida: Partida, textoDoResultado: textoDoResultado,
    linhaEmQuadrados: linhaEmQuadrados,
    COM_ACENTO: COM_ACENTO, SEM_ACENTO: SEM_ACENTO,
    AUSENTE: AUSENTE, PRESENTE: PRESENTE, CORRETA: CORRETA
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Regra;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  window.MilimRegra = Regra;

  // ============================ 2. A TELA ============================

  var contexto = window.milimDesafio;
  if (!contexto || !contexto.codigo) return;

  var lingua = contexto.lingua || '';
  var palavraSecreta = lerCodigo(contexto.codigo);
  // Codigo quebrado: a pagina fica como era (abrir no jogo e colar o codigo).
  if (palavraSecreta.length !== TAMANHO) return;

  var TEXTOS = {
    '': {
      aqui: 'ou jogue aqui mesmo ↓', enviar: 'ENVIAR', apagar: 'Apagar',
      fora: 'Essa palavra não está na lista.', repetida: 'Você já tentou essa palavra.', faltam: 'Faltam letras.',
      venceu: 'Acertou em {0}/6!', primeira: 'Acertou de primeira!', perdeu: 'Não foi dessa vez. A palavra era:',
      gostou: 'Gostou? No Milim tem uma palavra nova todo dia e dá para jogar com amigos.',
      compartilhar: 'COMPARTILHAR RESULTADO', copiado: 'Resultado copiado!', naoCopiou: 'Não deu para copiar.',
      dia: 'Esse desafio é a palavra de hoje. Toque em JOGAR e depois em PALAVRA DO DIA.',
      semana: 'Esse desafio é a palavra da semana. Toque em JOGAR e depois em PALAVRA DA SEMANA.',
      guardada: 'Esse desafio é uma palavra guardada para um dia especial. Volte a ele depois desse dia!',
      grade: 'Grade do jogo', teclado: 'Teclado'
    },
    en: {
      aqui: 'or play right here ↓', enviar: 'ENTER', apagar: 'Delete',
      fora: "That word isn't on the list.", repetida: 'You already tried that word.', faltam: 'Not enough letters.',
      venceu: 'You got it in {0}/6!', primeira: 'You got it on the first try!', perdeu: 'Not this time. The word was:',
      gostou: 'Enjoyed it? Milim has a new word every day, and you can play with friends.',
      compartilhar: 'SHARE RESULT', copiado: 'Result copied!', naoCopiou: "Couldn't copy.",
      dia: "This challenge is today's word. Tap PLAY, then WORD OF THE DAY.",
      semana: "This challenge is this week's word. Tap PLAY, then WORD OF THE WEEK.",
      guardada: 'This challenge is a word saved for a special day. Come back to it after that day!',
      grade: 'Game board', teclado: 'Keyboard'
    },
    es: {
      aqui: 'o juega aquí mismo ↓', enviar: 'ENVIAR', apagar: 'Borrar',
      fora: 'Esa palabra no está en la lista.', repetida: 'Ya probaste esa palabra.', faltam: 'Faltan letras.',
      venceu: '¡Acertaste en {0}/6!', primeira: '¡Acertaste a la primera!', perdeu: 'Esta vez no. La palabra era:',
      gostou: '¿Te gustó? En Milim hay una palabra nueva cada día y puedes jugar con amigos.',
      compartilhar: 'COMPARTIR RESULTADO', copiado: '¡Resultado copiado!', naoCopiou: 'No se pudo copiar.',
      dia: 'Este reto es la palabra de hoy. Toca JUGAR y luego PALABRA DEL DÍA.',
      semana: 'Este reto es la palabra de la semana. Toca JUGAR y luego PALABRA DE LA SEMANA.',
      guardada: 'Este reto es una palabra guardada para un día especial. ¡Vuelve a él después de ese día!',
      grade: 'Tablero del juego', teclado: 'Teclado'
    },
    tr: {
      aqui: 'ya da burada oyna ↓', enviar: 'GİR', apagar: 'Sil',
      fora: 'Bu kelime listede yok.', repetida: 'Bu kelimeyi zaten denedin.', faltam: 'Harf eksik.',
      venceu: '{0}/6 tahminde bildin!', primeira: 'İlk denemede bildin!', perdeu: 'Bu sefer olmadı. Kelime şuydu:',
      gostou: "Beğendin mi? Milim'de her gün yeni bir kelime var ve arkadaşlarınla oynayabilirsin.",
      compartilhar: 'SONUCU PAYLAŞ', copiado: 'Sonuç kopyalandı!', naoCopiou: 'Kopyalanamadı.',
      dia: "Bu meydan okuma bugünün kelimesi. OYNA'ya, sonra GÜNÜN KELİMESİ'ne dokun.",
      semana: "Bu meydan okuma haftanın kelimesi. OYNA'ya, sonra HAFTANIN KELİMESİ'ne dokun.",
      guardada: 'Bu meydan okuma özel bir gün için saklanan bir kelime. O günden sonra tekrar gel!',
      grade: 'Oyun tahtası', teclado: 'Klavye'
    },
    zh: {
      aqui: '或者直接在这里玩 ↓', enviar: '提交', apagar: '删除',
      fora: '这个词不在词库中。', repetida: '你已经试过这个词了。', faltam: '字母不够。',
      venceu: '{0}/6 次猜中！', primeira: '一次就猜中了！', perdeu: '这次没猜中。答案是：',
      gostou: '喜欢吗？Milim 每天都有新词，还能和朋友一起玩。',
      compartilhar: '分享结果', copiado: '结果已复制！', naoCopiou: '无法复制。',
      dia: '这个挑战是今天的词。点“开始游戏”，再点“每日一词”。',
      semana: '这个挑战是本周的词。点“开始游戏”，再点“每周一词”。',
      guardada: '这个挑战是为特别日子保留的词。请在那天之后再回来！',
      grade: '游戏格子', teclado: '键盘'
    }
  };
  var T = TEXTOS[lingua] || TEXTOS[''];

  var caixaDoJogo = document.getElementById('jogo');
  if (!caixaDoJogo) return;

  var ARQUIVO = 'palavras/' + (lingua || 'pt') + '.txt';
  var GUARDADO = 'milim_desafio_' + (lingua || 'pt') + '_' + contexto.codigo;

  // Quanto tempo cada casa leva para virar, e o intervalo entre elas.
  var VIRADA = 220;
  var fosco = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (fosco) VIRADA = 0;

  function baixarLista() {
    if (!window.fetch) return Promise.resolve(null);
    var espera = new Promise(function (resolver) { window.setTimeout(function () { resolver(null); }, 8000); });
    var pedido = window.fetch(ARQUIVO)
      .then(function (resposta) { return resposta.ok ? resposta.text() : null; })
      .then(function (texto) { return texto ? lerBanco(texto, lingua) : null; })
      .catch(function () { return null; });
    return Promise.race([pedido, espera]);
  }

  function criar(tag, classe, texto) {
    var elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  baixarLista().then(function (banco) {
    // Sem a lista, nada de grade: a pagina nao saberia dizer se a palavra e
    // a do dia (e a mostraria no fim). Fica o ABRIR NO MILIM e o codigo.
    if (!banco) return;
    var resposta = conferir(banco, palavraSecreta, numeroDoDia(new Date()));
    if (resposta === 'naoVale') return;
    if (resposta !== 'pode') { mostrarRecado(T[resposta]); return; }
    montarJogo(banco);
  });

  /** A palavra do dia, a da semana ou a guardada: so o recado, sem grade. */
  function mostrarRecado(texto) {
    var recado = criar('div', 'caixa recado', texto);
    caixaDoJogo.appendChild(recado);
    caixaDoJogo.classList.remove('escondido');
  }

  function montarJogo(banco) {
    var partida = new Partida(palavraSecreta, banco, lingua);
    var ocupado = false;          // as casas estao virando

    document.body.classList.add('jogando');

    caixaDoJogo.appendChild(criar('p', 'aqui', T.aqui));

    // ----- a grade -----
    var grade = criar('div', 'grade');
    grade.setAttribute('role', 'grid');
    grade.setAttribute('aria-label', T.grade);
    var aviso = criar('div', 'aviso-jogo');
    aviso.setAttribute('aria-live', 'assertive');
    grade.appendChild(aviso);
    var linhas = [];
    for (var l = 0; l < partida.maximo; l++) {
      var linha = criar('div', 'linha');
      linha.setAttribute('role', 'row');
      var casas = [];
      for (var c = 0; c < TAMANHO; c++) {
        var casa = criar('div', 'casa');
        casa.setAttribute('role', 'gridcell');
        casa.style.setProperty('--i', c);
        linha.appendChild(casa);
        casas.push(casa);
      }
      grade.appendChild(linha);
      linhas.push({ elemento: linha, casas: casas });
    }
    caixaDoJogo.appendChild(grade);

    // ----- o teclado (o mesmo do jogo: QWERTY, e o Ñ no fim da fila do meio no espanhol) -----
    var teclado = criar('div', 'teclado');
    teclado.setAttribute('aria-label', T.teclado);
    var teclas = {};
    var filas = ['QWERTYUIOP', 'ASDFGHJKL' + (lingua === 'es' ? ENHE : ''), 'ZXCVBNM'];
    for (var f = 0; f < filas.length; f++) {
      var fila = criar('div', 'fila');
      if (f === 2) fila.appendChild(teclaGrande(T.enviar, 'enviar', enviar));
      else if (f === 1 && lingua !== 'es') fila.appendChild(criar('span', 'vao'));
      for (var t = 0; t < filas[f].length; t++) {
        var letra = filas[f].charAt(t);
        var tecla = criar('button', 'tecla', letra);
        tecla.type = 'button';
        tecla.setAttribute('data-letra', letra);
        fila.appendChild(tecla);
        teclas[letra] = tecla;
      }
      if (f === 2) {
        var apagar = teclaGrande('⌫', 'apagar', apagarLetra);
        apagar.setAttribute('aria-label', T.apagar);
        fila.appendChild(apagar);
      } else if (f === 1 && lingua !== 'es') fila.appendChild(criar('span', 'vao'));
      teclado.appendChild(fila);
    }
    teclado.addEventListener('click', function (evento) {
      var alvo = evento.target;
      while (alvo && alvo !== teclado && !alvo.getAttribute('data-letra')) alvo = alvo.parentNode;
      if (!alvo || alvo === teclado) return;
      digitar(alvo.getAttribute('data-letra'));
      alvo.blur();
    });
    caixaDoJogo.appendChild(teclado);

    function teclaGrande(rotulo, classe, acao) {
      var botao = criar('button', 'tecla larga ' + classe, rotulo);
      botao.type = 'button';
      botao.addEventListener('click', function () { acao(); botao.blur(); });
      return botao;
    }

    // ----- o quadro do fim (escondido ate acabar) -----
    var fim = criar('div', 'caixa fim escondido');
    fim.setAttribute('aria-live', 'polite');
    caixaDoJogo.appendChild(fim);

    caixaDoJogo.classList.remove('escondido');

    // ----- o teclado de verdade (computador, ou teclado ligado no celular) -----
    document.addEventListener('keydown', function (evento) {
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      var onde = evento.target;
      var nome = onde && onde.tagName;
      if (nome === 'INPUT' || nome === 'TEXTAREA') return;
      if (evento.key === 'Enter') {
        // Enter num link ou botao da pagina e para eles, nao para a grade.
        if ((nome === 'A' || nome === 'BUTTON') && onde !== document.body) return;
        evento.preventDefault();
        enviar();
      } else if (evento.key === 'Backspace') {
        evento.preventDefault();
        apagarLetra();
      } else if (evento.key && evento.key.length === 1) {
        if (digitar(evento.key)) evento.preventDefault();
      }
    });

    // ----- o andamento guardado (quem recarregou a pagina) -----
    var guardadas = lerGuardado();
    for (var g = 0; g < guardadas.length && !partida.terminou(); g++) {
      for (var p = 0; p < guardadas[g].length; p++) partida.digitar(guardadas[g].charAt(p));
      if (!partida.enviar().aceita) { partida.linha = partida.linha.map(function () { return ' '; }); partida.posicao = 0; break; }
    }
    desenharTudo();
    if (partida.terminou()) mostrarFim(false);

    function lerGuardado() {
      try {
        var texto = window.localStorage && window.localStorage.getItem(GUARDADO);
        var lista = texto ? JSON.parse(texto) : [];
        return Object.prototype.toString.call(lista) === '[object Array]' ? lista.slice(0, TENTATIVAS) : [];
      } catch (erro) { return []; }
    }

    function guardar() {
      try {
        var palavras = partida.tentativas.map(function (tentativa) { return tentativa.palavra; });
        window.localStorage.setItem(GUARDADO, JSON.stringify(palavras));
      } catch (erro) { /* navegador sem localStorage (aba anonima): segue sem guardar */ }
    }

    // Enquanto as casas viram, da para ir digitando a proxima palavra (a
    // partida ja limpou a linha); so o ENVIAR espera a virada acabar.
    function digitar(letra) {
      var antes = partida.posicao;
      if (!partida.digitar(letra)) return false;
      desenharRascunho();
      var casa = linhas[partida.tentativas.length].casas[antes];
      casa.classList.remove('pulo');
      void casa.offsetWidth;          // reinicia a animacao
      casa.classList.add('pulo');
      return true;
    }

    function apagarLetra() {
      if (partida.apagar()) desenharRascunho();
    }

    function enviar() {
      if (ocupado || partida.terminou()) return;
      var indice = partida.tentativas.length;
      var resultado = partida.enviar();
      if (!resultado.aceita) {
        avisar(T[resultado.aviso] || '');
        var elemento = linhas[indice].elemento;
        elemento.classList.remove('tremer');
        void elemento.offsetWidth;
        elemento.classList.add('tremer');
        return;
      }
      guardar();
      ocupado = true;
      desenharLinha(indice, true);
      var tempo = VIRADA * (TAMANHO + 1) + 100;
      window.setTimeout(function () {
        ocupado = false;
        desenharTeclado();
        desenharRascunho();
        if (partida.terminou()) mostrarFim(true);
      }, tempo);
    }

    var relogioDoAviso = null;
    function avisar(texto) {
      aviso.textContent = texto;
      aviso.classList.add('visivel');
      if (relogioDoAviso !== null) window.clearTimeout(relogioDoAviso);
      relogioDoAviso = window.setTimeout(function () { aviso.classList.remove('visivel'); }, 1600);
    }

    function desenharLinha(indice, virando) {
      var tentativa = partida.tentativas[indice];
      // Depois de conferida, a palavra aparece com acento (AVIAO vira AVIÃO), como no jogo.
      var escrita = comAcento(banco, lingua, tentativa.palavra);
      var casas = linhas[indice].casas;
      for (var i = 0; i < casas.length; i++) {
        casas[i].textContent = escrita.charAt(i);
        casas[i].classList.remove('cheia', 'pulo');
        casas[i].setAttribute('data-e', tentativa.estados[i]);
        if (virando && VIRADA > 0) {
          casas[i].style.setProperty('--atraso', (i * VIRADA) + 'ms');
          casas[i].classList.add('virar');
        }
      }
    }

    function desenharRascunho() {
      var indice = partida.tentativas.length;
      if (indice >= partida.maximo) return;
      var casas = linhas[indice].casas;
      for (var i = 0; i < casas.length; i++) {
        var letra = partida.linha[i] === ' ' ? '' : partida.linha[i];
        casas[i].textContent = letra;
        if (letra) casas[i].classList.add('cheia'); else casas[i].classList.remove('cheia');
      }
    }

    function desenharTeclado() {
      for (var letra in teclas) {
        var estado = partida.teclado[letra];
        if (estado) teclas[letra].setAttribute('data-e', estado);
      }
    }

    function desenharTudo() {
      for (var i = 0; i < partida.tentativas.length; i++) desenharLinha(i, false);
      desenharTeclado();
      desenharRascunho();
    }

    function mostrarFim(rolar) {
      teclado.classList.add('escondido');
      fim.textContent = '';
      if (partida.venceu) {
        var vezes = partida.tentativas.length;
        fim.appendChild(criar('p', 'fim-titulo', vezes === 1 ? T.primeira : T.venceu.replace('{0}', vezes)));
      } else {
        fim.appendChild(criar('p', 'fim-titulo', T.perdeu));
        fim.appendChild(criar('p', 'palavra-revelada', comAcento(banco, lingua, partida.resposta)));
      }
      fim.appendChild(criar('p', 'fim-convite', T.gostou));

      // O botao da loja e o mesmo de baixo: Google Play, ou App Store no
      // iPhone (quem decide e a pagina, la no index.html).
      var daPagina = document.getElementById('baixar');
      var loja = criar('a', 'botao', daPagina ? daPagina.textContent.trim() : '');
      loja.id = 'baixar-fim';
      loja.href = daPagina ? daPagina.href : '#';
      if (daPagina && daPagina.classList.contains('escondido')) loja.classList.add('escondido');
      fim.appendChild(loja);

      var compartilhar = criar('button', 'botao secundario compartilhar', T.compartilhar);
      compartilhar.type = 'button';
      compartilhar.addEventListener('click', function () {
        // O link e o neutro, que serve para Android e iPhone (10/12/2026,
        // escolha do Philippe: 6.a): quem recebe pode ter o outro celular.
        compartilharResultado(textoDoResultado(partida, lingua, LINK_PARA_OS_DOIS));
      });
      fim.appendChild(compartilhar);

      fim.classList.remove('escondido');
      if (rolar && fim.scrollIntoView) fim.scrollIntoView({ behavior: fosco ? 'auto' : 'smooth', block: 'center' });
    }

    function compartilharResultado(texto) {
      if (navigator.share) {
        navigator.share({ text: texto }).catch(function (erro) {
          // Fechar a janela de compartilhar nao e erro; o resto cai na copia.
          if (!erro || erro.name !== 'AbortError') copiar(texto);
        });
        return;
      }
      copiar(texto);
    }

    function copiar(texto) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(function () { avisarNoFim(T.copiado); },
          function () { copiarDoJeitoAntigo(texto); });
        return;
      }
      copiarDoJeitoAntigo(texto);
    }

    function copiarDoJeitoAntigo(texto) {
      var campo = criar('textarea');
      campo.value = texto;
      campo.setAttribute('readonly', '');
      campo.style.position = 'fixed';
      campo.style.opacity = '0';
      document.body.appendChild(campo);
      campo.select();
      var deu = false;
      try { deu = document.execCommand('copy'); } catch (erro) { deu = false; }
      document.body.removeChild(campo);
      avisarNoFim(deu ? T.copiado : T.naoCopiou);
    }

    function avisarNoFim(texto) {
      var anterior = fim.querySelector('.copiado');
      if (anterior) fim.removeChild(anterior);
      fim.appendChild(criar('p', 'copiado', texto));
    }
  }
})();
