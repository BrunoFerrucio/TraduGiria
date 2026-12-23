import { clean, states } from '../../../packages/contracts/src/index.js'

// Gírias do card da página inicial: [UF, gíria, definição curta, exemplo, descrição do desenho].
// A gíria precisa estar no dicionário, para traduzir sem usar a IA, e ter um desenho de
// 550 × 245 em public/destaque, com o nome sem acentos e com hífens.
// prettier-ignore
const rows = [
  ['RS', 'Lagartear', 'Ficar ao sol para se aquecer ou descansar.', 'Vamos lagartear depois do almoço?', 'Lagarto de óculos de sol descansando em uma pedra'],
  ['RS', 'Pandorga', 'O brinquedo de papel que voa com o vento.', 'Vamos soltar pandorga?', 'Pipa colorida voando presa a um carretel'],
  ['RS', 'Bergamota', 'A fruta também chamada de tangerina.', 'Quer uma bergamota?', 'Tangerina sorridente de óculos de sol'],
  ['RS', 'Cusco', 'Cachorro, em geral pequeno e sem raça.', 'O cusco latiu a noite toda.', 'Cachorrinho caramelo sentado com a língua de fora'],
  ['RS', 'Minuano', 'O vento frio do inverno gaúcho.', 'O minuano entrou pela janela.', 'Nuvem soprando vento frio em uma árvore'],
  ['RS', 'Cair os butiás do bolso', 'Ficar muito surpreso.', 'Me caíram os butiás do bolso.', 'Bolso de calça com cara de espanto deixando cair butiás'],
  ['SC', 'Istepô', 'Pessoa difícil ou travessa. Também se usa por brincadeira.', 'Vem cá, istepô!', 'Gato com cara de travesso derrubando um vaso de flor'],
  ['PR', 'Vina', 'A salsicha do cachorro-quente.', 'Um lanche com duas vinas.', 'Cachorro-quente com mostarda e óculos de sol'],
  ['SP', 'Rolê', 'Saída com amigos ou volta sem destino certo.', 'Bora dar um rolê?', 'Tênis em cima de um skate passando pela cidade'],
  ['SP', 'Busão', 'O ônibus da cidade.', 'Perdi o busão.', 'Ônibus com passageiros passando pela cidade'],
  ['SP', 'Padoca', 'Jeito carinhoso de dizer padaria.', 'Vamos tomar café na padoca.', 'Padaria com toldo listrado e uma xícara de café'],
  ['SP', 'Rachar o bico', 'Rir muito.', 'Rachei o bico com esse vídeo.', 'Passarinho chorando de rir com o bico rachado'],
  ['RJ', 'Maneiro', 'Algo que chama a atenção de um jeito positivo.', 'Que lugar maneiro!', 'Bondinho do Pão de Açúcar sobre o mar'],
  ['ES', 'Taruíra', 'A lagartixa que anda pelas paredes.', 'Tem uma taruíra na parede.', 'Lagartixa na parede de olho em um inseto'],
  ['MG', 'Trem', 'Serve para falar de qualquer coisa: objetos, situações ou ideias.', 'Que trem bom!', 'Trem a vapor nos trilhos'],
  ['MG', 'Uai', 'Expressa dúvida, espanto ou ênfase.', 'Uai, você já voltou?', 'Vaca confusa com um balão de interrogação e exclamação'],
  ['GO', 'Custoso', 'Criança arteira ou pessoa difícil.', 'Esse menino é custoso.', 'Macaco pendurado em um galho mostrando a língua'],
  ['DF', 'Camelo', 'A bicicleta, na fala de Brasília.', 'Fui de camelo para a aula.', 'Bicicleta com cesta em frente a prédios de Brasília'],
  ['MT', 'Vôte', 'Expressa espanto ou reprovação.', 'Vôte, que susto!', 'Coruja assustada de olhos arregalados'],
  ['BA', 'Ó paí ó', 'Chama a atenção para alguma coisa.', 'Ó paí ó, que confusão!', 'Binóculo com olhos curiosos nas lentes'],
  ['BA', 'Paletar', 'Fazer um trajeto longo a pé.', 'Tive que paletar até em casa.', 'Tartaruga caminhando com mochila, chapéu e cajado'],
  ['BA', 'Barril', 'Uma situação difícil ou algo impressionante.', 'Essa prova foi barril!', 'Barril preocupado com um pavio aceso'],
  ['PE', 'Arretado', 'Elogia algo muito bom. Também pode ser alguém bravo.', 'Que som arretado!', 'Sanfona cercada de notas musicais'],
  ['PE', 'Jerimum', 'O legume também chamado de abóbora.', 'Carne-seca com jerimum.', 'Abóbora sorridente'],
  ['PE', 'Pirangueiro', 'Pessoa que não gosta de gastar.', 'Deixe de ser pirangueiro.', 'Cofre de porquinho trancado com corrente e cadeado'],
  ['CE', 'Avexado', 'Com pressa ou ansioso.', 'Ele saiu avexado para o trabalho.', 'Despertador correndo e suando'],
  ['CE', 'Rebolar no mato', 'Jogar alguma coisa fora.', 'Pode rebolar no mato.', 'Bola de papel caindo em uma lixeira entre arbustos'],
  ['PA', 'Égua', 'Expressa surpresa ou admiração, conforme o tom.', 'Égua, que chuva!', 'Égua surpresa debaixo de um guarda-chuva'],
  ['PA', 'Carapanã', 'O mosquito que pica à noite.', 'Os carapanãs não me deixaram dormir.', 'Mosquito voando com cara de quem vai aprontar'],
  ['AM', 'Curumim', 'Menino, palavra de origem tupi.', 'O curumim foi nadar.', 'Menino sorridente remando uma canoa no rio'],
]
export const featured = rows.map(([uf, term, definition, example, alt]) => ({
  uf,
  term,
  definition,
  example,
  alt,
  state: states.find(([id]) => id === uf)![1],
  art: '/destaque/' + clean(term).replace(/[^a-z]+/g, '-') + '.svg',
}))
// Uma por visita: a escolha dura até a página ser aberta ou recarregada.
export const pick = () => featured[Math.floor(Math.random() * featured.length)]
