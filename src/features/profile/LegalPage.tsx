import type { MouseEvent } from "react";

export type LegalView = "privacidade" | "termos";
const documents: Record<LegalView, string> = {
  privacidade:
    "### Quem cuida do Fitilho\n\nO Fitilho é um projeto independente mantido por Luan Victor. Para falar sobre privacidade e exercer seus direitos, entre em contato pelo [GitHub](https://github.com/Luzin7) ou pelo [LinkedIn](https://www.linkedin.com/in/lvictordutra/).\n\n### Quais dados usamos e para quê\n\nO Fitilho tem uma estante neste navegador e recursos de clubes pela internet. Os dados tratados dependem do que você escolhe usar:\n\n- **Estante local:** nome ou apelido, livros, progresso de leitura, avaliações, anotações e preferências que você registrar ficam no armazenamento deste navegador. Clubes usados no modo local também ficam neste dispositivo. Eles podem ser perdidos se você limpar os dados do navegador, trocar de aparelho ou perder acesso ao dispositivo.\n- **Sessão de convidado:** para usar recursos online, criamos uma conta de convidado com o nome ou apelido escolhido, um identificador e dados de sessão. Se a sessão for perdida, pode não ser possível recuperar o acesso à conta de convidado.\n- **Entrada com Google:** quando disponível e escolhida por você, usamos o identificador da conta Google e o nome de exibição para criar ou reconhecer sua conta. A solicitação de acesso ao Google inclui perfil e endereço de e-mail; a aplicação usa o identificador e o nome para a conta Fitilho. O Google também trata dados segundo suas próprias políticas.\n- **Clubes online e leituras sincronizadas:** podemos guardar o nome do clube, seus membros, livros, páginas, anotações, reações, sugestões, votos e marcos. Dados de uma leitura individual também podem ser enviados ao serviço quando a funcionalidade de sincronização estiver disponível e for usada.\n- **Busca de livros e segurança:** o termo ou ISBN pesquisado é enviado à Open Library ou à BrasilAPI para localizar livros. Não incluímos nome ou identificação da conta na consulta de busca feita pelo Fitilho. A infraestrutura recebe informações técnicas da conexão, como endereço IP; quando a busca passa pelo servidor Fitilho, usamos um identificador derivado do IP para limitar buscas excessivas. Conforme o caminho de busca, o provedor externo pode receber o IP da conexão. Evite digitar dados pessoais na busca.\n- **Contato:** usamos o conteúdo da mensagem e o endereço informado para responder e atender pedidos.\n\nUsamos esses dados para oferecer a estante e os clubes solicitados, manter sessões, executar recursos escolhidos por você, proteger o serviço e responder solicitações. As bases legais podem incluir a execução de contrato ou procedimentos preliminares pedidos por você, para fornecer funcionalidades solicitadas; o legítimo interesse, para segurança e prevenção de uso abusivo, observados seus direitos; e o cumprimento de obrigação legal, quando aplicável. Quando uma operação exigir consentimento, pediremos uma autorização específica antes de realizá-la; você poderá revogá-la.\n\n### Quem pode ver o que você escreve\n\nO conteúdo marcado para o clube pode ser visto por seus membros, respeitado o limite da página de leitura de cada pessoa na funcionalidade aplicável. Quem recebe um convite pode entrar no clube; compartilhe o link ou código apenas com pessoas de sua confiança. Membros podem copiar ou registrar o conteúdo que visualizarem. Não publique informações sensíveis suas ou de terceiros sem necessidade e sem autorização apropriada.\n\n### Armazenamento, cookies e cópia das leituras\n\nA estante local usa o armazenamento do navegador, não uma conta na nuvem. Você pode exportar e importar uma cópia JSON pelo perfil; a cópia pode conter seus dados e os dados de clubes locais, portanto guarde-a com cuidado. Importar uma cópia substitui os dados locais abrangidos por ela. Os dados locais não são apagados automaticamente quando você sai da sessão online. Para apagá-los, use os controles disponíveis no serviço ou limpe os dados do site no navegador, depois de guardar qualquer cópia desejada.\n\nNos recursos online, usamos o cookie essencial `fitilho_session` para manter a sessão por até 30 dias. Na entrada pelo Google, usamos também o cookie temporário `fitilho_oauth_state`, por até 10 minutos, para proteger a autenticação. Esses cookies não são usados pelo Fitilho para anúncios ou rastreamento publicitário. Bloqueá-los pode impedir o uso dos recursos online. Outros serviços que você acessar, como o Google, têm suas próprias práticas.\n\n### Compartilhamento e transferência internacional\n\nUsamos a Cloudflare para hospedagem, processamento e banco de dados dos recursos online. O Google é usado somente se você escolher sua autenticação. A Open Library e a BrasilAPI atendem às buscas, como explicado acima. Prestadores podem receber informações técnicas necessárias à conexão e segurança. Não vendemos seus dados pessoais.\n\nEsses serviços podem processar dados fora do Brasil. Informações adicionais sobre essas operações podem ser solicitadas pelo contato acima.\n\n### Por quanto tempo guardamos\n\nOs dados locais permanecem no navegador até que você os apague ou o armazenamento seja removido. Dados de sessão e dados online são conservados enquanto necessários para oferecer os recursos usados, atender solicitações, proteger o serviço ou cumprir obrigações legais, observado o direito de solicitar exclusão. A validade de um cookie não equivale à exclusão automática da conta ou de todos os registros no servidor.\n\nVocê pode pedir a exclusão de conta e dados online pelo contato acima. Poderemos solicitar informações proporcionais para confirmar sua identidade e avaliar o pedido. Dados que precisem ser conservados por obrigação legal ou por outra hipótese prevista em lei poderão ser mantidos pelo período aplicável. O encerramento de uma sessão não apaga automaticamente a conta, as notas ou o clube. O tratamento de conteúdos compartilhados e eventuais cópias de segurança será informado na resposta ao pedido.\n\n### Seus direitos\n\nNos termos da LGPD, você pode solicitar confirmação da existência de tratamento, acesso, correção, anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade, portabilidade quando aplicável, eliminação dos dados tratados com consentimento nas hipóteses legais, informações sobre compartilhamentos e sobre a possibilidade de não consentir, além da revogação do consentimento. Também pode se opor a tratamento realizado em desconformidade e apresentar petição à ANPD. Alguns direitos dependem de requisitos e exceções legais.\n\nPara exercer seus direitos, envie sua solicitação ao contato desta política. Responderemos nos prazos aplicáveis. Se a sessão de convidado tiver sido perdida, precisaremos avaliar como comprovar a titularidade sem expor dados de outras pessoas.\n\n### Mudanças nesta política\n\nPodemos atualizar esta política quando o serviço ou suas práticas mudarem. A versão atual ficará disponível nesta página; quando exigido por lei, comunicaremos mudanças relevantes por meio adequado.",
  termos:
    "### O Fitilho\n\nO Fitilho é um espaço para organizar leituras e, quando disponíveis, participar de clubes com outras pessoas. É um projeto independente mantido por Luan Victor. Entre em contato pelo [GitHub](https://github.com/Luzin7) ou pelo [LinkedIn](https://www.linkedin.com/in/lvictordutra/). Ao usar o serviço, você concorda com estes termos e com as regras aplicáveis à funcionalidade escolhida. O tratamento de dados é explicado na Política de Privacidade.\n\n### Sua estante e sua conta\n\nA estante local depende do navegador e do dispositivo. Faça cópias periódicas pelo perfil: não podemos recuperar uma cópia que exista apenas em um navegador perdido ou apagado. A importação substitui os dados locais abrangidos pelo arquivo.\n\nPara recursos online, você pode usar uma sessão de convidado ou, quando disponível, entrar com Google. Guarde o acesso ao dispositivo e à sua conta. Perder uma sessão de convidado pode impedir a recuperação do acesso. Sair da sessão não exclui seus dados online.\n\n### Clubes e conteúdo\n\nO acesso aos clubes online ocorre por convite. Quem tem o link ou código pode compartilhá-lo; trate-o como informação privada. O conteúdo compartilhado no clube pode ser visto por membros conforme a funcionalidade e o progresso de leitura, e poderá ser copiado por quem tiver acesso. Você continua responsável por decidir o que publica.\n\nVocê mantém os direitos sobre o conteúdo que cria. Ao enviá-lo ao Fitilho, autoriza seu armazenamento, processamento, reprodução e exibição na medida necessária para fornecer o serviço e mostrar o conteúdo às pessoas autorizadas, de acordo com suas escolhas. Essa autorização é limitada a essas finalidades e dura enquanto necessária para executá-las ou atender obrigações legais; a exclusão não recolhe cópias já feitas por outras pessoas.\n\nPublique apenas conteúdo que você tenha direito de compartilhar. Não envie obras integrais, cópias não autorizadas de livros, dados pessoais de terceiros sem base adequada, ameaças, assédio, discriminação, conteúdo ilegal ou código malicioso. Não tente acessar contas ou clubes sem autorização, contornar limites de segurança ou prejudicar o serviço. Citações e trechos de terceiros devem respeitar a lei e os direitos dos titulares.\n\nVocê pode relatar abuso ou possível violação de direitos pelo contato acima. Podemos analisar denúncias e, quando necessário, restringir acesso ou remover conteúdo para proteger pessoas, cumprir a lei ou impedir abuso, considerando as circunstâncias e os direitos envolvidos.\n\n### Livros, marcas e links\n\nOs direitos sobre livros, textos, marcas e outros materiais de terceiros pertencem aos respectivos titulares. A indicação de um título ou a disponibilização de ferramentas de anotação não concede licença para reproduzir uma obra. O nome Fitilho e os elementos próprios do serviço também estão sujeitos aos direitos aplicáveis.\n\nSe adicionarmos links de afiliados, eles serão identificados. Podemos receber uma comissão por uma compra feita por esses links, sem custo adicional ao leitor pelo uso do link. Produtos e páginas externas são oferecidos por terceiros, sujeitos às suas próprias condições.\n\n### Disponibilidade e mudanças\n\nO Fitilho é oferecido gratuitamente nesta versão e pode apresentar falhas ou interrupções. Podemos atualizar, suspender ou encerrar funcionalidades e, quando possível, avisaremos com antecedência razoável e indicaremos como guardar seus dados. Não prometemos disponibilidade ininterrupta nem recuperação de dados mantidos apenas no seu navegador. Nada nestes termos afasta responsabilidade ou direitos que não possam ser excluídos pela lei brasileira.\n\n### Encerramento\n\nVocê pode parar de usar o Fitilho, apagar os dados locais no navegador e solicitar o encerramento de sua conta ou clube online pelo contato informado. Avaliaremos os efeitos para outros membros e os prazos e exceções legais de retenção. Podemos restringir ou encerrar o acesso em caso de violação destes termos, risco à segurança, exigência legal ou encerramento do serviço, com aviso quando cabível e possível.\n\n### Lei aplicável e foro\n\nAplicam-se as leis brasileiras. Para resolver dúvidas, procure primeiro o contato indicado acima. Se houver processo, ficam preservadas as regras legais de competência, inclusive o direito do consumidor de demandar no foro de seu domicílio quando aplicável.",
};

function inline(text: string) {
  return text
    .split(/(\*\*.*?\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^\s)]+\))/g)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**"))
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("`") && part.endsWith("`"))
        return <code key={index}>{part.slice(1, -1)}</code>;
      const link = part.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
      if (link)
        return (
          <a
            key={index}
            href={link[2]}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link[1]}
          </a>
        );
      return part;
    });
}
export function LegalPage({
  page,
  back,
}: {
  page: LegalView;
  back: () => void;
}) {
  const blocks = documents[page].split(/\n\n+/);
  return (
    <main className="fit-main legal-page">
      <button className="fit-link" onClick={back}>
        ← Voltar
      </button>
      <h1>
        {page === "privacidade" ? "Política de Privacidade" : "Termos de Uso"}
      </h1>
      {blocks.map((block, index) => {
        if (block.startsWith("### "))
          return <h2 key={index}>{inline(block.slice(4))}</h2>;
        if (block.startsWith("- "))
          return (
            <ul key={index}>
              {block.split("\n").map((line, i) => (
                <li key={i}>{inline(line.slice(2))}</li>
              ))}
            </ul>
          );
        return <p key={index}>{inline(block)}</p>;
      })}
    </main>
  );
}
export function LegalLinks({ open }: { open: (page: LegalView) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>, page: LegalView) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    open(page);
  }
  return (
    <div className="legal-links">
      <nav aria-label="Informações legais">
        <a
          href="/privacidade"
          onClick={(event) => follow(event, "privacidade")}
        >
          Privacidade
        </a>
        <a href="/termos" onClick={(event) => follow(event, "termos")}>
          Termos de Uso
        </a>
      </nav>
      <p>
        O Fitilho usa cookies essenciais de sessão e segurança do login, sem
        cookies próprios de rastreamento ou anúncios.{" "}
        <a
          href="/privacidade"
          onClick={(event) => follow(event, "privacidade")}
        >
          Saiba mais
        </a>
        .
      </p>
    </div>
  );
}
