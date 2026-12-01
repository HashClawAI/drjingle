/* Present the teaching model's Chinese vocabulary through one-to-one English
   glosses. All numeric calculations and tokenization use the original model. */
(() => {
  const source = globalThis.WordModel;
  const glosses = {
    "下雨":"rain", "了":"now", "，":",", "出门":"go out", "记得":"remember", "带":"bring",
    "雨伞":"umbrella", "。":".", "<结束>":"<end>", "雨衣":"raincoat", "折叠伞":"folding umbrella",
    "可以":"can", "我们":"we", "今天":"today", "外面":"outside", "天晴":"sunny", "帽子":"hat",
    "水":"water", "墨镜":"sunglasses", "天冷":"cold", "围巾":"scarf", "手套":"gloves"
  };
  const originals = new Map(Object.entries(glosses).map(([token,gloss])=>[gloss,token]));
  const prompts = source.prompts.map(prompt => ({
    text: prompt.tokens.map(token => glosses[token]).join(" / "),
    label: glosses[prompt.label],
    tokens: prompt.tokens.map(token => glosses[token])
  }));
  globalThis.WordModel = {
    ...source, prompts, vocab:source.vocab.map(t=>glosses[t]), eos:glosses[source.eos],
    tokenize(text) {
      const i=prompts.findIndex(prompt=>prompt.text===text);
      const original=i<0?text:source.prompts[i].text;
      return source.tokenize(original).map(token=>glosses[token]);
    },
    run(tokens) {
      const trace=source.run(tokens.map(t=>originals.get(t)));
      return {...trace,predictions:trace.predictions.map(p=>({...p,token:glosses[p.token]}))};
    },
    next(tokens,mode) { return glosses[source.next(tokens.map(t=>originals.get(t)),mode)]; }
  };
})();
