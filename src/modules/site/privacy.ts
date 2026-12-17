/**
 * Política de privacidade do site e da área dos integrantes (LGPD). Também é a página que o Google exige
 * para mostrar o nome do bloco na tela "Escolha uma conta". A loja tem o seu próprio aviso (shop/privacy.ts).
 * Modelo de partida: a direção deve revisar o texto.
 */
export interface SitePrivacySection { title: string; paragraphs: string[] }

export function buildSitePrivacyNotice(orgName: string, email: string | null): SitePrivacySection[] {
  return [
    {
      title: 'Quem cuida dos seus dados',
      paragraphs: [`Este site, a loja e a área dos integrantes são do ${orgName}, que é o responsável pelos dados tratados aqui.`],
    },
    {
      title: 'Entrar com o Google',
      paragraphs: [
        'Na área dos integrantes e na loja, você entra com a sua conta Google. O Google nos informa apenas o seu nome, o seu e-mail e a sua foto de perfil.',
        'Usamos esses dados só para identificar você e ligar a sua conta ao seu cadastro no bloco (pelo e-mail). Não temos acesso à sua senha, aos seus e-mails nem a nenhum outro dado da sua conta Google, e não publicamos nada em seu nome.',
      ],
    },
    {
      title: 'Quais dados tratamos',
      paragraphs: [
        'Site e fotos: não pedimos nenhum dado. Os vídeos são exibidos pelo YouTube no modo de privacidade reforçada.',
        'Formulários de inscrição: os dados que você preenche (como nome, contato, data de nascimento e informações sobre a sua participação).',
        'Área dos integrantes: o seu cadastro, a sua participação em cada ciclo (naipe, instrumento, funções), presença nos ensaios e eventos e as suas contribuições e cobranças.',
        'Loja: os dados do pedido, descritos no aviso de privacidade da loja.',
      ],
    },
    {
      title: 'Para que usamos',
      paragraphs: [
        'Para organizar o bloco: inscrições, ensaios, presença, repertório, eventos, comunicação com os integrantes e a cobrança das contribuições.',
        'Não usamos seus dados para propaganda e não os vendemos.',
      ],
    },
    {
      title: 'Quem vê os seus dados',
      paragraphs: [
        'Cada pessoa vê só o que o papel dela permite: o integrante vê o próprio cadastro e, dos colegas ativos, só o nome, onde tocam, o aniversário (sem o ano) e, de quem toca no mesmo naipe, o telefone; professores e monitores veem o seu grupo; a direção vê o necessário para organizar o bloco. Dados mais sensíveis só a direção vê, e cada consulta fica registrada.',
      ],
    },
    {
      title: 'Com quem compartilhamos',
      paragraphs: [
        'Apenas com os serviços que fazem o sistema funcionar: hospedagem do site (Cloudflare), banco de dados (Supabase), login (Google), pagamento das cobranças e da loja (InfinitePay) e envio de e-mails.',
      ],
    },
    {
      title: 'Por quanto tempo guardamos',
      paragraphs: [
        'Guardamos o cadastro enquanto você participa do bloco e pelo tempo necessário para o controle financeiro e a história do bloco. Inscrições antigas são anonimizadas automaticamente, e os registros de auditoria são apagados após 24 meses.',
      ],
    },
    {
      title: 'Cookies e armazenamento no aparelho',
      paragraphs: [
        'Não usamos cookies de propaganda nem de rastreamento. Guardamos no seu navegador apenas o necessário para você continuar conectado, o seu carrinho da loja e as suas preferências de exibição.',
      ],
    },
    {
      title: 'Seus direitos',
      paragraphs: [
        'Você pode pedir a confirmação de que tratamos seus dados, uma cópia deles, a correção de dados errados e a eliminação dos que não precisamos mais guardar. Também pode desligar o acesso pelo Google a qualquer momento, nas configurações da sua conta Google.',
        email ? `Para isso, fale com a gente pelo e-mail ${email}.` : 'Para isso, fale com a direção do bloco.',
      ],
    },
  ]
}
