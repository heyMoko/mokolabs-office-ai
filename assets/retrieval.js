(function (root) {
  function terms(text) {
    return [...new Set((String(text).toLowerCase().match(/[가-힣a-z0-9]+/g) || [])
      .filter(term => term.length >= 2))];
  }

  function selectEvidence(question, hits, limit = 3) {
    const queryTerms = terms(question);
    const candidates = hits.map((hit, order) => {
      const content = `${hit.name} ${hit.part ?? hit.text ?? ''}`.toLowerCase();
      const matched = queryTerms.filter(term => content.includes(term)).length;
      const coverage = queryTerms.length ? matched / queryTerms.length : 0;
      const nameTerms = terms(hit.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' '));
      const named = nameTerms.some(term => term.length >= 3 && question.toLowerCase().includes(term));
      return {...hit, order, rankScore: hit.score + 0.035 * coverage + (named ? 0.04 : 0)};
    });
    const selected = [];
    const usedDocuments = new Set();
    while (selected.length < limit && candidates.length) {
      candidates.sort((a, b) => {
        const scoreA = a.rankScore - (usedDocuments.has(a.docId ?? a.name) ? 0.07 : 0);
        const scoreB = b.rankScore - (usedDocuments.has(b.docId ?? b.name) ? 0.07 : 0);
        return scoreB - scoreA || b.score - a.score || a.order - b.order;
      });
      const next = candidates.shift();
      if (selected.length && next.rankScore < selected[0].rankScore - 0.12) break;
      selected.push(next);
      usedDocuments.add(next.docId ?? next.name);
    }
    return selected;
  }

  function citedIndexes(answer, count) {
    const found = new Set();
    for (const match of String(answer).matchAll(/\[자료\s*(\d+(?:\s*,\s*(?:자료\s*)?\d+)*)\]/g)) {
      for (const n of match[1].match(/\d+/g) || []) {
        const index = Number(n) - 1;
        if (index >= 0 && index < count) found.add(index);
      }
    }
    return [...found].sort((a,b) => a-b);
  }
  root.OfficeRetrieval = {selectEvidence, citedIndexes};
  if (typeof module !== 'undefined') module.exports = root.OfficeRetrieval;
})(typeof window !== 'undefined' ? window : globalThis);
