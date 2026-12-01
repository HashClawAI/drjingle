/* One live arithmetic microscope per host. Coordinates in the graph API are zero-based. */
(() => {
  "use strict";
  const instances = new WeakMap();
  const mono = "mp-mono";
  const create = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const format = x => {
    if (!Number.isFinite(x)) return x === -Infinity ? "−∞" : x === Infinity ? "+∞" : "—";
    if (x === 0) return "0";
    const abs = Math.abs(x);
    const str = (abs < .0001 || abs >= 1e5) ? x.toExponential(3) : String(Number(x.toPrecision(5)));
    return str.replace(/-/g, "−");
  };
  const coord = (ref, symbol) => (symbol || ref.id) + "[" + (ref.row + 1) + ", " + (ref.col + 1) + "]";
  function button(label, handler, cls) {
    const b = create("button", cls || "mp-control", label);
    b.type = "button"; b.addEventListener("click", handler);
    return b;
  }
  function mount(host, {node, row, col, inspection, onSource = () => {}}) {
    instances.get(host)?.destroy();
    const root = create("section", "mp-root");
    root.setAttribute("aria-label", "Cell calculation microscope");
    const value = node.values[row][col];
    const terms = inspection.terms || [];
    const sources = inspection.sources || [];
    const scale = inspection.scale ?? 1;
    const summary = create("div", "mp-summary");
    const coordinate = create("code", "mp-coordinate", coord({id:node.id,row,col}, node.symbol));
    const result = create("output", "mp-result", format(value));
    result.setAttribute("aria-label", "Cell result " + format(value));
    summary.append(coordinate, result);
    root.append(summary);
    if (inspection.formula) root.append(create("div", "mp-formula " + mono, inspection.formula));
    host.replaceChildren(root);
    let timer = null, cursor = 0, disposed = false;
    let stop = () => {};
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const visibility = () => { if (document.hidden) stop(); };
    const preference = e => { if (e.matches) stop(); };
    const owner = {
      destroy() {
        if (disposed) return;
        disposed = true;
        stop();
        document.removeEventListener("visibilitychange", visibility);
        reduce?.removeEventListener?.("change", preference);
        onSource(null);
        if (root.parentElement === host) root.remove();
        instances.delete(host);
      }
    };
    instances.set(host, owner);
    function explanation(open) {
      if (!inspection.detail) return;
      if (open) root.append(create("p", "mp-detail", inspection.detail));
      else {
        const d = create("details", "mp-expander");
        d.append(create("summary", "", "How this is calculated"),create("p", "mp-detail", inspection.detail));
        root.append(d);
      }
    }
    if (!terms.length) {
      explanation(true);
      if (sources.length) {
        const title = create("p", "mp-title", "Source cells");
        root.append(title);
        const list = create("div", "mp-sources");
        list.setAttribute("role", "group");list.setAttribute("aria-label", "Select a source to highlight it in the model");
        let selected = null;
        for (const ref of sources) {
          const name = coord(ref,ref.symbol);
          const b = button("",()=>{
            const clear = selected === b;
            selected?.setAttribute("aria-pressed","false");
            selected = clear ? null : b;
            if (selected) selected.setAttribute("aria-pressed","true");
            onSource(clear ? null : ref);
          },"mp-source");
          b.setAttribute("aria-pressed", "false");
          const fullLabel = (ref.label ? ref.label + ", " : "") + name + (ref.value !== undefined ? ", value " + format(ref.value) : "");
          b.title = fullLabel;
          if (["weight","activation","attention","output"].includes(ref.kind)) b.dataset.kind=ref.kind;
          b.setAttribute("aria-label","Highlight in 3D: " + fullLabel);
          b.append(create("span","mp-source-id " + mono,name));
          if(ref.value !== undefined) b.append(create("span",mono,format(ref.value)));
          list.append(b);
        }
        root.append(list);
      }
      return owner;
    }

    const sums = [];
    for (const term of terms) sums.push((sums.length ? sums[sums.length-1] : 0) + term.product);
    const total = sums[sums.length-1];
    const colors = {weight:"#c9aff4",activation:"#8cdbbf",attention:"#8acdd2",output:"#f2b293"};
    const leftKind = terms[0].left?.kind, rightKind = terms[0].right?.kind;
    if (colors[leftKind]) root.style.setProperty("--mp-a",colors[leftKind]);
    if (colors[rightKind]) root.style.setProperty("--mp-b",colors[rightKind]);
    const caption = create("div", "mp-caption");
    caption.append(create("strong", "mp-title", "Dot product, term by term"));
    const index = create("output", "mp-index " + mono);
    caption.append(index);root.append(caption);
    const pair = create("div", "mp-strip-shell");
    const railLabels = create("div","mp-rail-labels");
    railLabels.setAttribute("aria-hidden","true");
    railLabels.append(create("span","","entries"), create("span","mp-left","L"),create("span","mp-right","R"));
    const viewport = create("div", "mp-strip-view");
    const strip = create("div", "mp-strip");
    strip.setAttribute("role","group");strip.setAttribute("aria-label","Dot-product terms. Use the left and right arrows to inspect adjacent terms.");
    viewport.append(strip);pair.append(railLabels,viewport);root.append(pair);
    const maxA = Math.max(...terms.map(t=>Math.abs(t.a)),1e-12);
    const maxB = Math.max(...terms.map(t=>Math.abs(t.b)),1e-12);
    const stripButtons = terms.map((t,k)=>{
      const b = button("",()=>manual(k),"mp-term");
      const aa = create("i","mp-block mp-a"),bb = create("i","mp-block mp-b");
      aa.style.setProperty("--mp-strength",String(.25+.75*Math.abs(t.a)/maxA));
      bb.style.setProperty("--mp-strength",String(.25+.75*Math.abs(t.b)/maxB));
      aa.setAttribute("aria-hidden","true");bb.setAttribute("aria-hidden","true");
      const describe = "Term "+(k+1)+", left factor "+format(t.a)+", right factor "+format(t.b)+", product "+format(t.product);
      b.title = describe; b.setAttribute("aria-label",describe);
      b.append(create("span","mp-k",String(k+1)),aa,bb);strip.append(b);return b;
    });
    const operands = create("div","mp-operands");
    const a = create("div","mp-operand mp-left"), b = create("div","mp-operand mp-right");
    const aRef=create("small"), bRef=create("small"), aVal=create("code"), bVal=create("code");
    a.append(aRef,aVal);b.append(bRef,bVal);operands.append(a,create("span","mp-times","×"),b);
    root.append(operands);
    const readout = create("dl", "mp-readout");
    const termValue=create("dd",mono), sumValue=create("dd",mono), sumLabel=create("dt");
    readout.append(create("dt","","Product"),termValue,sumLabel,sumValue);
    root.append(readout);
    let reset, prev, next, play;
    const controls=create("div","mp-controls");
    reset=button("Reset",()=>manual(0));prev=button("Prev",()=>manual(cursor-1));
    next=button("Next",()=>manual(cursor+1));play=button("Play",()=>{
      if(timer!==null){stop();return;}
      if(document.hidden)return;
      if(cursor === terms.length-1) draw(0);
      timer = window.setInterval(()=>{
        if(disposed || !root.isConnected){owner.destroy();return;}
        if(document.hidden){stop();return;}
        draw(cursor+1);
        if(cursor===terms.length-1) stop();
      },reduce?.matches?1800:1100);
      syncPlay();
    },"mp-control mp-start");
    reset.title="Return to the first term";prev.title="Inspect the previous term";next.title="Inspect the next term";
    if(terms.length === 1) play.disabled=true;
    controls.append(reset,prev,play,next);root.append(controls);
    function syncPlay(){
      const playing = timer!==null;
      play.textContent = playing ? "Pause" : "Play";
      play.setAttribute("aria-pressed",String(playing));
      play.setAttribute("aria-label",playing?"Pause the dot product":"Play the dot product");
    }
    stop = () => { if(timer!==null){window.clearInterval(timer);timer=null;}syncPlay(); };
    document.addEventListener("visibilitychange",visibility);
    reduce?.addEventListener?.("change",preference);
    function draw(nextIndex){
      cursor = Math.min(terms.length-1,Math.max(0,nextIndex));
      const t=terms[cursor], n=cursor+1;
      index.value = n+" / "+terms.length;
      stripButtons.forEach((item,i)=>{
        item.tabIndex=i===cursor?0:-1;
        item.setAttribute("aria-pressed",String(i===cursor));
      });
      const target = stripButtons[cursor];
      const r = target.getBoundingClientRect(), clip = viewport.getBoundingClientRect();
      if(r.right>clip.right) viewport.scrollLeft += r.right-clip.right+2;
      if(r.left<clip.left) viewport.scrollLeft -= clip.left-r.left+2;
      aRef.textContent = t.left ? coord(t.left,t.left.symbol) : "Left factor";
      bRef.textContent = t.right ? coord(t.right,t.right.symbol) : "Right factor";
      aRef.title=aRef.textContent;bRef.title=bRef.textContent;
      aVal.textContent=format(t.a);bVal.textContent=format(t.b);
      termValue.textContent=format(t.product);
      sumLabel.textContent="First "+n+" terms summed";
      sumValue.textContent=format(sums[cursor]);
      if(t.left || t.right)onSource(t.left || null,t.right || null);
      else onSource(null);
      // Keep keyboard focus on an action even when the selected term is an endpoint.
      prev.setAttribute("aria-disabled",String(cursor===0)); next.setAttribute("aria-disabled",String(cursor===terms.length-1));
    }
    function manual(k) {
      stop();
      if(k<0||k>=terms.length)return;
      draw(k);
    }
    strip.addEventListener("keydown",e=>{
      const offsets={ArrowLeft:cursor-1,ArrowRight:cursor+1,Home:0,End:terms.length-1};
      if(!Object.hasOwn(offsets,e.key))return;
      e.preventDefault();manual(Math.max(0,Math.min(terms.length-1,offsets[e.key])));
      stripButtons[cursor].focus({preventScroll:true});
    });
    const full=create("p","mp-total");
    full.textContent = scale===1
      ? terms.length+" terms sum to "+format(total)+"."
      : "Sum the "+terms.length+" terms to get "+format(total)+", then multiply by "+format(scale)+". The result is approximately "+format(total*scale)+".";
    root.append(full);
    explanation(false);
    syncPlay();draw(0);
    return owner;
  }
  globalThis.MicroProbe={mount,unmount(host){instances.get(host)?.destroy();}};
})();
