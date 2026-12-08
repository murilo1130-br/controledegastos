// Mascote: aparência de cada humor e frases do balão. Funções puras (devolvem HTML já escapado).
import { esc, formatCurrency, formatPct, plural } from './format.js';

// anim: [nome, duração (s), curva, atraso (s), repetições] — tudo para sozinho em poucos segundos
export const MOODS = {
  neutro:   { chip: 'Sem lançamentos',  icon: 'wallet', img: 'busto',    anim: [['mBreath', 3.2, 'ease-in-out', 0, 2]] },
  otimo:    { chip: 'Economia ótima',   icon: 'check',  img: 'busto',    anim: [['mHop', 0.9, 'ease-out', 0, 1], ['mBreath', 3.2, 'ease-in-out', 0.9, 2]] },
  ok:       { chip: 'Sob controle',     icon: 'shield', img: 'busto',    anim: [['mTilt', 1, 'ease-in-out', 0, 1], ['mBreath', 3.2, 'ease-in-out', 1, 2]] },
  atencao:  { chip: 'Atenção',          icon: 'alert',  img: 'atencao',  anim: [['mWiggle', 0.8, 'ease-in-out', 0, 1], ['mBreath', 3.2, 'ease-in-out', 0.8, 2]] },
  estourou: { chip: 'Limite estourado', icon: 'alert',  img: 'estourou', anim: [['mShake', 0.6, 'ease-in-out', 0, 2]] },
  critico:  { chip: 'Alerta crítico',   icon: 'flame',  img: 'critico',  anim: [['mShake', 0.5, 'ease-in-out', 0, 3]] },
};

/** Valor em negrito para o balão */
const B = (v) => `<b>${formatCurrency(v)}</b>`;

/** Frases do balão para a situação do mês (resultado de analyzeMonth). */
export function phrasesFor(a) {
  const refDe = a.hasBudget ? 'do orçamento' : 'da renda';
  const refObj = a.hasBudget ? 'o orçamento' : 'a renda do mês';
  const pct = a.ratio !== null ? formatPct(a.ratio) : '';
  const catOver = a.overCats.map((r) => `${esc(r.cat)} passou do limite em ${B(r.val - r.lim)}. Bora rever?`);
  const p = [];
  switch (a.mood) {
    case 'neutro':
      p.push('Bora começar? Toque no + e lance seu primeiro gasto.', 'Mês novinho! Vamos manter as contas em dia juntos.');
      break;
    case 'otimo':
      if (a.ratio !== null) p.push(`Mandou bem! Ainda sobram ${B(a.free)} ${refDe}.`, `Assim que eu gosto: você usou só ${pct} ${refDe}.`);
      if (a.perDay) p.push(`No ritmo certo: dá pra gastar ${B(a.perDay)} por dia até o fim do mês.`);
      p.push(a.invest > 0 ? `E ainda separou ${B(a.invest)} pra investir. Orgulho!` : 'Economia em dia! Que tal investir uma parte?');
      break;
    case 'ok':
      p.push(`Tudo sob controle: você usou ${pct} ${refDe}.`);
      if (a.perDay) p.push(`Dá pra gastar ${B(a.perDay)} por dia até o fim do mês. Sem exagero, hein?`);
      p.push(`Tá indo bem, mas fica de olho: restam ${B(a.free)}.`);
      break;
    case 'atencao':
      p.push(...catOver);
      if (a.ratio === null) {
        p.push('Tem gasto, mas nenhuma receita lançada este mês. Cadê o salário?');
      } else {
        p.push(`Opa! Já foi ${pct} ${refDe}. Segura a onda!`);
        if (a.free > 0) p.push(`Calma lá... restam só ${B(a.free)}${a.perDay ? `, uns ${B(a.perDay)} por dia` : ''}.`);
      }
      break;
    case 'estourou':
      p.push(`Sério?! Você estourou ${refObj} em ${B(-a.free)}.`, 'Mais um gasto? Hora de cortar o supérfluo!', ...catOver);
      break;
    case 'critico':
      p.push(`ALERTA! Você já gastou ${pct} ${refDe}!`, `Assim não dá! São ${B(-a.free)} acima do limite.`,
        'Para tudo! Nada de compra por impulso até o mês virar.', ...catOver);
      break;
  }
  return p;
}

/** Medidor "gasto x orçamento" (ou null, quando não há referência ou lançamentos). */
export function meterFor(a) {
  if (!(a.ref > 0) || !a.txs.length) return null;
  const refDe = a.hasBudget ? 'do orçamento' : 'da renda';
  let hint;
  if (a.free < 0) hint = `Você excedeu ${a.hasBudget ? 'o teto mensal' : 'a renda do mês'} em ${B(-a.free)}`;
  else if (a.daysLeft > 0) hint = `Restam ${B(a.free)} · ${plural(a.daysLeft, 'dia', 'dias')} até o fim do mês`;
  else hint = `Sobraram ${B(a.free)} ${refDe}`;
  return {
    label: a.hasBudget ? 'Gasto x orçamento' : 'Gasto x renda',
    value: `${formatCurrency(a.expense)} / ${formatCurrency(a.ref)}`,
    pct: formatPct(a.ratio),
    fill: Math.min(a.ratio, 1) * 100,
    hint,
    suggestBudget: !a.hasBudget,
  };
}
