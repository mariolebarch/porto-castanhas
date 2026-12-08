/* =====================================================================
   Porto Castanhas · configuração
   1. Cole aqui a URL e a chave "anon public" do Supabase
      (Supabase > Project Settings > API). A chave anon é pública por design:
      a segurança fica nas regras do banco (supabase/schema.sql).
   2. Sem essas duas chaves o site roda em MODO DEMONSTRAÇÃO
      (dados de exemplo salvos só no navegador).
   ===================================================================== */
window.PC_CONFIG = {
  supabaseUrl: 'https://zdlwajzmrqsbnxixxkvp.supabase.co',          // ex.: 'https://abcdefgh.supabase.co'
  supabaseAnonKey: 'sb_publishable__wsyOAzCsvJWCyKJm6fmXg_bKRBBq33',      // ex.: 'eyJhbGciOi...'

  whatsapp: '553182917047', // número do WhatsApp Business (só números, com 55)
  catalogo: 'https://wa.me/c/553182917047',
  instagram: 'https://www.instagram.com/porto_castanhas/',
  freteGratisAcima: 0,      // 0 = sem frete grátis; ex.: 250 = grátis acima de R$ 250
  estoqueBaixo: 5           // a partir de quantos pacotes o painel avisa "estoque baixo"
};
