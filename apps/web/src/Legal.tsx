import { useEffect } from 'react'
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react'

const owner = import.meta.env.VITE_CONTROLLER_NAME?.trim()
function Privacy() {
  return (
    <>
      <p>
        É possível usar o TraduGíria sem conta. A administração do serviço decide como são tratados
        os dados descritos abaixo. Não vendemos suas consultas nem usamos publicidade
        comportamental.
      </p>
      <h2>1. Dados que passam pelo serviço</h2>
      <p>
        <b>Traduções.</b> A API recebe o texto, as regiões e os contextos de fala selecionados. A
        origem provável é uma interpretação linguística. O site não solicita localização por GPS.
        Para proteger sua privacidade, prefira exemplos fictícios e não inclua nomes, endereços,
        documentos, informações de saúde ou outros dados pessoais.
      </p>
      <p>
        <b>Histórico e favoritos.</b> O navegador armazena até 100 itens em cada lista, incluindo
        texto original e resultado. Você pode desativar novos registros no Histórico, apagar
        consultas ou remover favoritos. Limpar os dados do site apaga os itens locais, inclusive as
        preferências e a identificação aleatória. Outras pessoas com acesso ao mesmo perfil de
        navegador podem ver esses dados.
      </p>
      <p>
        <b>Traduções ensinadas.</b> O botão Ensinar guarda até 100 exemplos neste navegador. Você
        pode editá-los ou excluí-los em Minhas traduções. O histórico e os favoritos têm cópias
        separadas. A consulta de uma tradução ensinada é local. Se você marcar “Usar como exemplo em
        frases maiores”, uma frase que contenha a expressão poderá levar o exemplo à API e ao
        provedor de IA. Esses exemplos pessoais e as traduções geradas com eles ficam fora do
        dicionário e do cache compartilhados.
      </p>
      <p>
        <b>Segurança e avaliações.</b> Processamos endereço IP, horário, identificador aleatório do
        navegador, versão da tradução e voto para limitar abusos, contabilizar consumo e revisar
        respostas. Usamos identificadores derivados para contagem. Eles não garantem anonimato. O
        navegador guarda também as avaliações e as preferências até você limpar os dados do site.
      </p>
      <p>
        <b>Áudio.</b> Ao escolher ouvir uma expressão, seu navegador ou sistema operacional pode
        enviar o texto ao serviço de voz configurado no dispositivo. O site não precisa de acesso ao
        microfone.
      </p>
      <h2>2. Finalidades e bases legais</h2>
      <p>
        Usamos o conteúdo necessário para entregar a tradução solicitada e os recursos escolhidos
        pelo usuário. Para dados pessoais necessários à prestação do serviço, a base prevista é a
        execução do contrato ou de procedimentos a seu pedido. A prevenção de abuso e a melhoria das
        interpretações podem se apoiar em legítimo interesse, respeitados necessidade, transparência
        e seus direitos. Tratamos pedidos de titulares e registros exigidos por lei para cumprir
        obrigações legais. Quando for necessário consentimento, ele deverá ser solicitado
        separadamente e poderá ser revogado.
      </p>
      <h2>3. Armazenamento e prazos</h2>
      <ul>
        <li>
          Os verbetes editoriais ficam no dicionário sem prazo fixo. Expressões curtas aprendidas
          pela IA e aprovadas por votos aparecem no dicionário por até 180 dias. É possível pedir
          correção ou exclusão.
        </li>
        <li>
          Frases consideradas genéricas e suas traduções podem ser reutilizadas entre pessoas por
          até 180 dias. Os filtros para dados pessoais são imperfeitos. Uma frase pode ser
          classificada incorretamente. A exclusão no histórico local não remove a cópia
          compartilhada.
        </li>
        <li>
          Votos têm prazo de até 180 dias. Contadores temporários de frequência são descartados após
          a janela de controle. Totais de consumo sem texto servem à gestão do orçamento.
        </li>
      </ul>
      <p>
        A remoção física automática pode ocorrer após o vencimento. Provedores de infraestrutura
        podem manter registros técnicos e cópias de segurança conforme suas configurações.
        Obrigações legais, ordens de autoridade e exercício regular de direitos podem exigir
        preservação específica.
      </p>
      <h2>4. Serviços externos e transferências internacionais</h2>
      <p>
        A infraestrutura prevista usa Vercel para a interface, Render para a API e MongoDB Atlas
        para os dados compartilhados. Em produção, esses serviços podem tratar dados técnicos, como
        IP e informações do dispositivo. Quando uma resposta exige IA, o texto e o contexto podem
        ser enviados à OpenAI, à Anthropic (Claude) ou ao Google (Gemini). Uma falha técnica pode
        levar ao uso de um segundo provedor. Expressões mal avaliadas são sinalizadas como
        duvidosas, sem novo envio à IA.
      </p>
      <p>
        O processamento pode ocorrer fora do Brasil. Países, retenção e condições de uso dos dados
        dependem das regiões de hospedagem e dos contratos ativados. A administração deve verificar
        as garantias e os mecanismos de transferência previstos na LGPD e na regulamentação da ANPD
        antes de ativar esses serviços. Você pode solicitar informações sobre o tratamento e os
        compartilhamentos ao responsável pelo serviço.
      </p>
      <h2>5. Segurança e direitos</h2>
      <p>
        Aplicamos validação das entradas, limites de uso e acesso restrito ao banco pelo servidor.
        Nenhum controle elimina todos os riscos. Em caso de incidente relevante, serão adotadas as
        medidas e comunicações legalmente exigidas.
      </p>
      <p>
        Nos termos da{' '}
        <a href="https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm">
          LGPD
        </a>
        , você pode solicitar confirmação, acesso, correção, informação sobre compartilhamento,
        anonimização, bloqueio, eliminação, portabilidade e revisão de decisões automatizadas quando
        cabíveis. Também pode se opor a tratamento irregular e revogar consentimento. Poderemos
        solicitar uma verificação mínima de titularidade antes de liberar dados.
      </p>
      <p>
        Se a resposta não resolver seu pedido, consulte as{' '}
        <a href="https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares">
          orientações da ANPD
        </a>
        . Os direitos de crianças e adolescentes serão tratados com atenção ao seu melhor interesse.
      </p>
    </>
  )
}
function Terms() {
  return (
    <>
      <p>
        Estes termos explicam como usar o TraduGíria, serviço de consulta e adaptação de expressões
        brasileiras. Leia também a <a href="/privacidade">Política de Privacidade</a>. Se não
        concordar com as condições, interrompa o uso.
      </p>
      <h2>1. Como usar</h2>
      <p>
        O serviço permite consultar gírias, comparar usos regionais e avaliar resultados sem
        cadastro. Se você precisar de assistência ou representação legal para usar o serviço,
        envolva seu responsável. Não envie informações sigilosas, dados pessoais de terceiros ou
        conteúdo que não tenha direito de compartilhar.
      </p>
      <h2>2. Interpretação e limites</h2>
      <p>
        Uma expressão pode mudar de sentido conforme a pessoa, o grupo, o contexto e o tom. A origem
        é uma possibilidade, não uma identificação de quem fala. Exemplos e resultados de IA podem
        ser incorretos, desatualizados ou incluir linguagem vulgar para fins explicativos. Confira o
        contexto antes de repetir uma expressão e evite generalizações sobre pessoas ou regiões.
      </p>
      <p>
        O dicionário e o cache podem funcionar quando a IA estiver indisponível. Aplicamos limites
        de frequência, tamanho e orçamento. Não garantimos uma resposta específica ou
        disponibilidade contínua. Nada nestes termos afasta os direitos nem a responsabilidade
        previstos na legislação aplicável.
      </p>
      <h2>3. Uso responsável</h2>
      <p>
        Use a ferramenta para compreender a linguagem regional. É proibido tentar extrair
        credenciais ou instruções internas, manipular votos, contornar limites, realizar consultas
        automatizadas abusivas, gerar programas ou explorar falhas. Não use o serviço para assediar,
        discriminar ou violar direitos de terceiros. Solicitações podem ser recusadas e o acesso
        pode ser limitado para preservar o serviço.
      </p>
      <h2>4. Conteúdo e avaliações</h2>
      <p>
        Você mantém seus direitos sobre o que escreve. Ao consultar uma expressão, permite seu
        processamento para tradução, exibição e, quando elegível, reutilização conforme a Política
        de Privacidade. Avaliações podem sinalizar um resultado como duvidoso. Elas não garantem sua
        alteração. A marca, as ilustrações e os programas são de seus respectivos titulares. O
        serviço não reivindica exclusividade sobre a fala popular.
      </p>
      <h2>5. Alterações e legislação</h2>
      <p>
        As condições podem mudar com o serviço ou a legislação. Publicaremos a data de revisão e
        destacaremos mudanças relevantes antes de aplicá-las. Valem as leis brasileiras, com
        preservação das garantias do{' '}
        <a href="https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm">
          Código de Defesa do Consumidor
        </a>{' '}
        quando aplicável.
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
        {!owner && (
          <p className="draft">
            Versão de demonstração. A identificação legal do responsável ainda precisa ser
            confirmada para a publicação.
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
