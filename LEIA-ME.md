# Porto Castanhas: loja virtual + painel de gestão

Site estático (HTML, CSS e JavaScript, sem build) com banco de dados no Supabase e hospedagem no Cloudflare Pages a partir do GitHub.

- `index.html`: a loja. Vitrine com estoque em tempo real, carrinho, frete pelo CEP, checkout e cotação para empresas.
- `admin.html`: o painel do cliente. Resumo de faturamento e lucro, pedidos do site, vendas (inclusive fora do site), estoque, produtos e despesas.

Sem as chaves do Supabase, os dois rodam em **modo demonstração**: dados de exemplo salvos só no navegador. É bom para apresentar ao cliente antes de configurar.

## Como ver no computador

Abra uma janela do PowerShell na pasta do projeto e rode:

```powershell
python -m http.server 5173
```

Depois acesse `http://localhost:5173` (loja) e `http://localhost:5173/admin.html` (painel).

## O que a loja faz

1. Vitrine lida do banco. Preço, foto e estoque mudam pelo painel; peso esgotado aparece como "Esgotado", e com 5 pacotes ou menos aparece "Últimas N".
2. Carrinho salvo no navegador. Não deixa colocar mais do que tem em estoque.
3. Frete pelo CEP, saindo de Ipatinga (CEP 35164-238):
   1. Mototáxi com taxa fixa por bairro (34 bairros). O bairro vem do CEP (ViaCEP, com BrasilAPI e AwesomeAPI de reserva).
   2. Bairro de Ipatinga fora da tabela: usa o bairro de nome parecido ou a média (R$ 11,60), marcado como estimado.
   3. Santana do Paraíso, Coronel Fabriciano e Timóteo fora da tabela: "a combinar".
   4. Demais cidades: Correios em 7 faixas (valores estimados).
4. Checkout: o pedido é gravado no banco (os preços são conferidos no servidor) e o cliente envia o resumo pelo WhatsApp.
5. Cotação para empresas gera a mensagem para o WhatsApp.

## Animações

- Castanhas de caju e castanhas-do-pará realistas, geradas em código (`js/castanhas.js`), com relevo, textura e luz. Cada uma sai um pouco diferente.
- Elas passam devagar pelo topo e por várias seções, em profundidades diferentes, e sempre ficam atrás do texto. O mouse afasta as castanhas, um toque espalha as que estão perto, e a rolagem faz elas girarem e acelerarem.
- Também há: texto que acende com a rolagem, faixa horizontal "Por que castanha?", rota do mototáxi que anda com a rolagem, letreiro e uma castanha que voa até o carrinho.
- Quem tem a opção de reduzir movimento ligada no aparelho vê tudo parado.

## O que o painel faz

| Aba | Para quê |
|---|---|
| Resumo | Faturamento, lucro bruto, despesas, lucro líquido, vendas, ticket médio, comparação com o período anterior, gráfico por dia ou mês, vendas por canal e produtos mais vendidos. Avisa sobre pedidos pendentes, estoque baixo e produto sem custo. |
| Pedidos do site | Pedidos aguardando pagamento. "Marcar como pago" baixa o estoque e lança a venda. "Cancelar" devolve o estoque se o pedido já estava pago. |
| Vendas | Todas as vendas do período, filtradas por canal. "Nova venda" registra vendas fora do site (WhatsApp, presencial, iFood, outro), com preço livre. Também exporta uma planilha CSV. |
| Estoque | Pacotes por produto e peso, valor investido e lucro potencial. "+ Entrada" soma pacotes, atualiza o custo e pode lançar a compra como despesa. "Ajustar" corrige a contagem (perda, brinde, conferência). Inclui o histórico de movimentações. |
| Produtos | Criar e editar produtos, foto, pesos, preço e custo. Também mostra ou oculta o produto na loja. |
| Despesas | Lançar custos (mercadoria, embalagens, marketing...) para calcular o lucro líquido. |

O lucro bruto usa o **custo por pacote** cadastrado em cada peso. Sem custo, o painel avisa que o lucro está superestimado.

## Colocar no ar (GitHub + Supabase + Cloudflare)

### 1. Supabase (banco e login)
1. Crie um projeto em supabase.com (plano gratuito).
2. Vá em **SQL Editor > New query**, cole todo o arquivo `supabase/schema.sql` e clique em **Run**. Isso cria as tabelas, as regras de segurança, as funções, o espaço para fotos e os produtos iniciais (com estoque 0 e custo 0).
3. Vá em **Authentication > Users > Add user** e crie o e-mail e a senha do seu cliente.
4. De volta ao SQL Editor, rode (trocando o e-mail):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'email-do-cliente@exemplo.com';
   ```
5. Em **Authentication > Sign In / Providers**, desligue "Allow new users to sign up", para ninguém criar conta sozinho.
6. Em **Project Settings > API**, copie a **Project URL** e a chave **anon public** e cole em `js/config.js` (`supabaseUrl` e `supabaseAnonKey`). A chave anon pode ficar no site: quem protege os dados são as regras do banco. Nunca use a chave `service_role` no site.

### 2. GitHub
Crie um repositório (pode ser privado) e envie esta pasta.

### 3. Cloudflare Pages
1. **Workers & Pages > Create > Pages > Connect to Git** e escolha o repositório.
2. Framework preset: **None**. Build command: em branco. Output directory: `/`.
3. Depois de publicado, ligue o domínio do cliente em **Custom domains**.

Cada envio novo ao GitHub atualiza o site sozinho.

## Segurança (já configurada no schema.sql)

- Quem visita a loja só lê produtos ativos (sem ver o custo) e só cria pedidos pela função `criar_pedido`, que recalcula os preços no servidor e confere o estoque.
- Vendas, despesas, estoque e pedidos só podem ser lidos e alterados por quem está na tabela `admins`.
- Baixa e devolução de estoque acontecem em funções no banco, numa operação só, para não haver estoque negativo em vendas ao mesmo tempo.

## Onde ajustar

| O quê | Onde |
|---|---|
| WhatsApp, catálogo, Instagram, frete grátis, limite de "estoque baixo" | `js/config.js` |
| Tabela de bairros do mototáxi, faixas dos Correios, CEP de origem | `js/frete.js` |
| Textos da loja | `index.html` |
| Cores e fontes | `css/site.css` (início do arquivo) |
| Produtos, preços, custos, fotos, estoque | no painel |

## Pendências

1. **Testar o banco no Supabase.** O `schema.sql` ainda não foi rodado num projeto real. Os testes foram feitos no modo demonstração, que segue as mesmas regras.
2. **Custo por pacote.** Cadastrar o custo real de cada peso no painel. Os custos da demonstração são inventados.
3. **Mix Tropical Nuts (250 g, R$ 16).** Entrou pela tabela de preços dos stories, mas ainda não tem foto: a vitrine mostra uma composição de castanhas. Cadastre a foto pelo painel.
4. **Drageados.** Ficaram de fora porque não têm preço na tabela.
5. **Frete dos Correios.** Os valores são estimados. Dá para recalibrar com cotações reais ou integrar o Melhor Envio (precisa de servidor).
6. **Pagamento.** Continua manual (Pix ou link de cartão pelo WhatsApp). O próximo passo seria integrar o Mercado Pago ou o Asaas.
7. **Itens legais.** Faltam CNPJ, política de troca e devolução e aviso de privacidade (LGPD).
8. **Bairros.** Conferir se "Cidade Nova" e "Parque Caravelas" são mesmo de Santana do Paraíso, e Veneza/Usipa com CEPs reais.
