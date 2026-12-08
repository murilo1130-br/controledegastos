// Configurações do app: categorias padrão, cores e limites do humor do mascote.

export const TX_TYPES = ['despesa', 'receita', 'investimento'];

// Categorias iniciais (vindas da planilha original)
export const DEFAULT_CATEGORIES = {
  receita: ['Salário', 'Plantões', 'Outros'],
  investimento: ['Caixinha', 'Previdência privada', 'Outros'],
  despesa: [
    'Seguro do carro', 'Estacionamento', 'Plano de saúde', 'Faculdade', 'Curso', 'IPVA',
    'Luz', 'Água', 'Celular', 'Gás', 'Internet',
    'Metrô', 'Ônibus', 'Uber', 'Combustível',
    'Supermercado', 'Feira', 'Padaria',
    'Medicamentos', 'Cabeleireiro', 'Academia',
    'Médico', 'Dentista', 'Hospital', 'Mecanico', 'Casa', 'Material escolar',
    'Viagens', 'Cinema/teatro', 'Socio e Ingresso Corinthians',
    'Roupas', 'Calçados', 'Acessórios', 'Presentes', 'Fatura do cartão de crédito',
  ],
};

// Cores dos gráficos (ordem fixa, validada para daltonismo sobre o grafite).
// As 7 maiores categorias ganham uma cor; o restante entra em "Outros" (cinza).
export const CHART_COLORS = ['#338CED', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#0AAC23', '#9887EF'];
export const OTHERS_COLOR = '#52525B';
export const TYPE_COLORS = { receita: '#00A888', despesa: '#EB6263', investimento: '#9887EF' };

// Humor do mascote pela fração gasta do orçamento (ou da renda, sem orçamento)
export const MOOD_THRESHOLDS = {
  critico: 1.2,  // acima de 120%
  estourou: 1,   // acima de 100%
  atencao: 0.85, // a partir de 85%
  ok: 0.6,       // a partir de 60%
};

// Limite por categoria: a partir desta fração a barra fica amarela
export const LIMIT_WARN = 0.8;

// Limites de entrada (evitam valores absurdos ou textos enormes)
export const MAX_AMOUNT = 999_999_999;
export const MAX_DESC = 80;
export const MAX_CATEGORY = 40;

// Chaves de armazenamento (mantidas iguais às da primeira versão do app)
export const STORE_KEYS = {
  transactions: 'fin_transactions',
  categories: 'fin_categories',
  budget: 'fin_budget',
  limits: 'fin_limits',
};
