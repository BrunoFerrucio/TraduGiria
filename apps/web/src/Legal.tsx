import { useEffect, type ReactNode } from 'react'
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react'

// Definidos no .env da raiz ou na Vercel. Ambos ficam públicos.
const owner = import.meta.env.VITE_CONTROLLER_NAME?.trim()
const email = import.meta.env.VITE_CONTACT_EMAIL?.trim()
const write = email ? (
  <>
    escreva para <a href={'mailto:' + email}>{email}</a>
  </>
) : (
  'use o canal de contato, que será informado antes da publicação'
)

const Item = ({ title, children }: { title: string; children: ReactNode }) => (
  <li>
    <b>{title}</b> {children}
  </li>
)

function Privacy() {
  return (
    <>
      <p>
        O TraduGíria funciona sem cadastro, sem anúncios e sem ferramentas de rastreamento. Esta
        política explica o que acontece com o que você digita, de acordo com a Lei Geral de Proteção
        de Dados (LGPD, Lei nº 13.709/2018).
      </p>
      <h2>Em resumo</h2>
      <ul>
        <li>Não pedimos nome, e-mail, telefone nem localização.</li>
        <li>Histórico, favoritos e traduções ensinadas ficam só no seu navegador.</li>
        <li>
          O que não está no dicionário pode ser enviado a um serviço de inteligência artificial. Por
          isso, não escreva dados pessoais no tradutor.
        </li>
        <li>Não vendemos dados nem criamos perfil de quem usa o site.</li>
      </ul>

      <h2>1. Quem é responsável</h2>
      <p>
        O controlador dos dados é {owner || 'a administração do TraduGíria'}. Para dúvidas e pedidos
        sobre privacidade, {write}.
      </p>

      <h2>2. Quais dados tratamos e para quê</h2>
      <ul>
        <Item title="Texto e regiões da consulta.">
          Servem para entregar a tradução que você pediu. Base legal: execução do serviço solicitado
          por você (art. 7º, V).
        </Item>
        <Item title="Endereço IP e identificador aleatório do navegador.">
          Servem para limitar abusos e controlar custos. O identificador é um código sorteado, sem
          ligação com seu nome. Nos contadores, os dois são guardados de forma embaralhada (hash).
          Base legal: legítimo interesse na segurança do serviço (art. 7º, IX).
        </Item>
        <Item title="Votos.">
          Indicam se uma resposta da IA ajudou. São guardados com um código derivado do
          identificador do navegador, para contar um voto por pessoa. Base legal: legítimo interesse
          em corrigir erros (art. 7º, IX).
        </Item>
        <Item title="Sugestões.">
          A gíria, o significado, o lugar e o comentário que você enviar servem para melhorar o
          dicionário. São guardados com um código derivado do identificador do navegador, sem nome
          nem contato, e podem ser conferidos com ajuda de IA. Base legal: legítimo interesse em
          corrigir e ampliar o dicionário (art. 7º, IX).
        </Item>
      </ul>
      <p>
        Se você incluir por engano dados pessoais, seus ou de outra pessoa, eles serão tratados
        apenas como parte do texto a traduzir.
      </p>

      <h2>3. O que fica no seu navegador</h2>
      <p>
        O site não usa cookies. Ele usa o armazenamento local do navegador para guardar até 100
        itens do histórico, 100 favoritos e 100 traduções ensinadas, além dos seus votos, da
        preferência de guardar o histórico e do identificador aleatório.
      </p>
      <p>
        Você pode desligar o histórico, apagar itens um a um ou limpar os dados do site nas
        configurações do navegador. Quem usa o mesmo navegador consegue ver esses itens. Uma
        tradução ensinada só sai do aparelho se você marcar “Usar como exemplo em frases maiores”.
        Nesse caso, ela acompanha a consulta e não é guardada nem mostrada a outras pessoas.
      </p>

      <h2>4. Inteligência artificial e respostas reaproveitadas</h2>
      <p>
        Primeiro procuramos no dicionário. Se a expressão não estiver lá, o texto, as regiões e o
        contexto escolhidos podem ser enviados a um provedor de IA: Anthropic (Claude), OpenAI ou
        Google (Gemini), conforme a configuração do serviço. Se a IA não conhecer uma expressão
        curta, ela pode pesquisá-la na internet. Não enviamos seu IP nem o identificador do
        navegador a eles.
      </p>
      <p>
        Para não repetir a consulta, a resposta pode ser guardada e mostrada a quem perguntar a
        mesma coisa. Filtros automáticos deixam de fora textos que parecem conter dados pessoais,
        mas eles podem falhar. Expressões de até três palavras ficam visíveis para quem administra o
        dicionário, que pode aprová-las, corrigi-las ou descartá-las. As aprovadas, também por
        votos, aparecem no dicionário público, sem indicar quem perguntou.
      </p>

      <h2>5. Por quanto tempo guardamos</h2>
      <ul>
        <Item title="Respostas da IA:">
          até 180 dias. Respostas sem sentido conhecido, em geral 7 dias.
        </Item>
        <Item title="Votos:">até 180 dias depois da última alteração.</Item>
        <Item title="Sugestões:">
          até 180 dias. As aprovadas passam a fazer parte do dicionário.
        </Item>
        <Item title="Contadores de uso por pessoa:">alguns minutos.</Item>
        <Item title="Gírias do dicionário:">
          enquanto forem úteis. Não identificam quem as sugeriu.
        </Item>
        <Item title="Total diário gasto com IA:">
          sem prazo, porque não contém texto nem dados pessoais.
        </Item>
      </ul>
      <p>
        A remoção automática pode levar algum tempo após o vencimento. Provedores de hospedagem
        podem manter registros técnicos e cópias de segurança por prazos próprios, e a lei pode
        exigir que certos registros sejam guardados.
      </p>

      <h2>6. Com quem compartilhamos</h2>
      <p>
        Com os serviços necessários para o site funcionar: Vercel (páginas), Render (servidor),
        MongoDB Atlas (banco de dados) e o provedor de IA. Eles tratam os dados para prestar esses
        serviços, conforme seus contratos. Também podemos fornecer informações quando uma lei ou
        ordem judicial exigir.
      </p>
      <p>
        Esses serviços podem processar dados fora do Brasil, inclusive nos Estados Unidos. A
        transferência deve seguir os mecanismos previstos nos arts. 33 a 36 da LGPD. Você pode pedir
        mais informações pelo contato desta página.
      </p>
      <p>
        O botão de ouvir usa a voz do seu navegador ou sistema, que pode enviar o texto ao
        fabricante. O site não acessa o microfone.
      </p>

      <h2>7. Seus direitos</h2>
      <p>
        A <a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm">LGPD</a>{' '}
        permite pedir confirmação do tratamento, acesso, correção, anonimização, bloqueio, exclusão,
        portabilidade e informações sobre compartilhamento, além de se opor a um tratamento. Para
        isso, {write}.
      </p>
      <p>
        Como não há cadastro, talvez não seja possível ligar um registro a você. Nesse caso, podemos
        pedir a expressão consultada e a data aproximada para localizá-lo. Se não ficar satisfeito
        com a resposta, você pode procurar a{' '}
        <a href="https://www.gov.br/anpd/pt-br">Autoridade Nacional de Proteção de Dados</a>.
      </p>

      <h2>8. Segurança</h2>
      <p>
        Limitamos consultas, validamos o que entra e o que a IA devolve e restringimos o acesso ao
        banco e ao painel de administração. Nenhum sistema é totalmente seguro. Se houver um
        incidente com risco relevante, avisaremos a ANPD e as pessoas afetadas, como a lei
        determina.
      </p>

      <h2>9. Crianças e adolescentes</h2>
      <p>
        O site é aberto ao público e pode mostrar gírias informais ou vulgares. Não pedimos dados de
        crianças. Recomendamos que menores usem o site com orientação de um responsável, que pode
        pedir a exclusão de dados enviados por engano.
      </p>

      <h2>10. Mudanças nesta política</h2>
      <p>
        Quando algo mudar, atualizaremos o texto e a data no topo. Mudanças importantes serão
        destacadas no site.
      </p>
    </>
  )
}
function Terms() {
  return (
    <>
      <p>
        Estes termos valem para quem usa o TraduGíria. Ao usar o site, você concorda com eles e com
        a <a href="/privacidade">Política de Privacidade</a>. Se não concordar, não use o serviço.
      </p>

      <h2>1. O serviço</h2>
      <p>
        O TraduGíria explica gírias e expressões brasileiras e sugere equivalentes entre regiões. É
        oferecido {owner ? 'por ' + owner : 'pela administração do TraduGíria'}, gratuito e sem
        cadastro.
      </p>

      <h2>2. O que esperar das respostas</h2>
      <p>
        As respostas vêm de um dicionário próprio ou de inteligência artificial. As da IA são
        identificadas na tela e podem estar erradas. O sentido de uma gíria muda conforme a pessoa,
        o lugar e o tom, e indicar uma região não significa que só ela use a expressão.
      </p>
      <p>
        O conteúdo é informativo. Não o use como única base para decisões jurídicas, médicas,
        profissionais ou de segurança. Algumas gírias são informais, vulgares ou ofensivas e
        aparecem apenas para explicar o que significam.
      </p>

      <h2>3. Uso permitido</h2>
      <p>Você pode usar o site livremente para entender e comparar expressões. Não é permitido:</p>
      <ul>
        <li>enviar dados pessoais, sigilosos ou de terceiros sem autorização;</li>
        <li>usar o site para ofender, discriminar, assediar ou violar direitos;</li>
        <li>fazer consultas automáticas em massa ou contornar os limites de uso;</li>
        <li>manipular votos;</li>
        <li>tentar acessar o painel de administração, o banco de dados ou as chaves do serviço;</li>
        <li>usar o tradutor para outras tarefas de IA, como escrever textos ou programas.</li>
      </ul>
      <p>Podemos recusar consultas ou limitar o acesso para proteger o serviço.</p>

      <h2>4. O que você escreve</h2>
      <p>
        Você continua dono do que escreve. Ao consultar, autoriza o uso do texto para gerar a
        tradução e, quando ele não parecer pessoal, o reaproveitamento da resposta para outras
        pessoas, como explica a Política de Privacidade.
      </p>
      <p>
        Traduções ensinadas ficam no seu navegador e não são publicadas. Já o que você envia em
        “Sugerir gíria” ou “Sugerir correção” é avaliado e pode ser publicado, com ou sem ajustes,
        sem indicar quem enviou. Votos ajudam a sinalizar erros, mas a decisão sobre o que entra no
        dicionário é de quem administra o site.
      </p>

      <h2>5. Propriedade intelectual</h2>
      <p>
        A marca, o visual, as ilustrações, o código e os textos do dicionário pertencem ao
        responsável pelo site ou a seus licenciantes. As gírias são da fala popular e podem ser
        usadas por qualquer pessoa. Citar definições com a fonte é permitido. Copiar o dicionário
        inteiro depende de autorização.
      </p>

      <h2>6. Disponibilidade e responsabilidade</h2>
      <p>
        O site pode mudar, ficar fora do ar ou atingir o limite diário de IA. Não garantimos que
        toda expressão terá resposta. Nas condições permitidas por lei, não respondemos por
        prejuízos causados pelo uso de uma tradução fora de contexto ou por uso contrário a estes
        termos.
      </p>
      <p>
        Nada aqui reduz direitos garantidos pelo{' '}
        <a href="https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm">
          Código de Defesa do Consumidor
        </a>
        , pelo Marco Civil da Internet ou pela LGPD.
      </p>

      <h2>7. Correções e contato</h2>
      <p>
        Encontrou uma definição errada, ofensiva ou que viola um direito seu? Para pedir uma
        correção, {write}. Informe a expressão e o motivo.
      </p>

      <h2>8. Mudanças, lei e foro</h2>
      <p>
        Podemos atualizar estes termos. A data no topo indica a versão em vigor, e mudanças
        importantes serão destacadas no site. Vale a lei brasileira. Conflitos podem ser levados ao
        foro do domicílio do consumidor.
      </p>
    </>
  )
}
export function Legal({ privacy }: { privacy: boolean }) {
  const title = privacy ? 'Política de Privacidade' : 'Termos de Uso'
  useEffect(() => {
    document.title = title + ' · TraduGíria'
  }, [title])
  return (
    <main className="legal">
      <a className="link" href="/">
        <ArrowLeft size={17} /> Voltar ao tradutor
      </a>
      <article>
        {privacy ? <ShieldCheck size={34} /> : <FileText size={34} />}
        <h1>{title}</h1>
        <p>Atualização de 22 de dezembro de 2026 · {owner || 'Administração do TraduGíria'}</p>
        {!(owner && email) && (
          <p className="draft">
            Versão de demonstração. Antes da publicação, falta informar{' '}
            {[!owner && 'o responsável pelo site', !email && 'o e‑mail de contato']
              .filter(Boolean)
              .join(' e ')}
            .
          </p>
        )}
        {privacy ? <Privacy /> : <Terms />}
      </article>
      <a href={privacy ? '/termos-de-uso' : '/privacidade'}>
        {privacy ? 'Termos de Uso' : 'Política de Privacidade'}
      </a>
    </main>
  )
}
