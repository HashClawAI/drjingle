/* Stage matrices and numerical explanations for a single decoder block. */
(() => {
  "use strict";
  const model = globalThis.WordModel;
  const tensor = (key, label, values) => ({key, symbol: key, label, values});
  const label = token => token === model.eos ? "结束标记" : token;

  function number(x) {
    if (x === 0) return "0";
    if (Math.abs(x) < 0.0001) return x.toExponential(2);
    return Number(x.toFixed(4)).toString();
  }
  function percent(x) {
    return x > 0 && x < 0.0001 ? "低于 0.01%" : (x * 100).toFixed(2) + "%";
  }
  function add(left, right, sum) {
    const sign = right < 0 ? " − " : " + ";
    return number(left) + sign + number(Math.abs(right)) + " ≈ " + number(sum);
  }
  function softmaxTerm(scores, index) {
    // Subtract a common maximum, as in the inference engine.
    const max = Math.max(...scores);
    const exponent = scores[index] - max;
    const denom = scores.reduce((sum, z) => sum + Math.exp(z - max), 0);
    return {term:"exp(" + number(exponent) + ") / " + number(denom), max};
  }

  function build(input) {
    const tokens = [...input];
    const trace = model.run(tokens);
    const last = tokens.length - 1;
    const d = model.info.dModel;
    const layers = [
      {
        name:"词元嵌入", short:"输入表示", english:"Token embedding", color:"#88dfc1",
        description:"将每个词元的嵌入与它的位置向量相加，得到进入模型的第一张表。一行对应一个位置，一列对应一个分量。",
        formula:"Xᵢ = E[idᵢ] + Pᵢ",
        tensors:[tensor("X","输入表示",trace.inputs)]
      },
      {
        name:"查询键值", short:"查询 · 键 · 值", english:"QKV projection", color:"#89c4f4",
        description:"先在每个位置内部做层归一化，再投影成三张表。查询与键用来算匹配分数，值提供稍后要汇集的信息。",
        formula:"Q = LN(X)WQ，K = LN(X)WK，V = LN(X)WV",
        tensors:[tensor("Q","查询",trace.queries),tensor("K","键",trace.keys),tensor("V","值",trace.values)]
      },
      {
        name:"因果注意力", short:"注意力", english:"Causal attention", color:"#c4abfa",
        description:"行表示正在读取信息的位置，列表示信息来源。先屏蔽右侧尚未出现的位置，再把每行的可见分数换成权重。",
        formula:"A = softmax行(QKᵀ / √12 + M)",
        tensors:[tensor("A","注意力权重",trace.attention)]
      },
      {
        name:"注意力残差", short:"残差合并", english:"Attention residual", color:"#efc387",
        description:"用每行注意力权重对值向量加权求和，经过输出投影，随后把更新加回原来的输入。",
        formula:"R = X + (AV)Wₒ",
        tensors:[tensor("R","第一次残差相加",trace.attentionResidual)]
      },
      {
        name:"前馈激活", short:"前馈激活", english:"Feed-forward activation", color:"#e4a2c5",
        description:"每个位置独立使用同一组参数。归一化后从 12 维展开到 24 维，再用 ReLU 将负值置零。",
        formula:"F = ReLU(LN(R)W₁)",
        tensors:[tensor("F","激活后的中间分量",trace.activated)]
      },
      {
        name:"层输出", short:"层输出", english:"Block output", color:"#8eced4",
        description:"前馈网络把 24 个激活值投回 12 维，再与第一次残差相加。三维图中的这张表保存整个计算块的输出。",
        formula:"H = R + FW₂",
        tensors:[tensor("H","第二次残差相加",trace.hidden)]
      },
      {
        name:"词表概率", short:"输出概率", english:"Output probabilities", color:"#f5a491",
        description:"取最后一个位置的表示，归一化并为词表打分。softmax 把分数换成下一词元的概率，每一列对应一种候选。",
        formula:"p = softmax(LN(H末)Wᵤ)",
        tensors:[tensor("p","原始词表概率",[trace.positionProbabilities[last]])]
      }
    ];

    function inspect(layerIndex,key,row,col) {
      const chosen = layers[layerIndex]?.tensors.find(t => t.key === key);
      if (!chosen || !Number.isInteger(row) || !Number.isInteger(col) || chosen.values[row]?.[col] === undefined) {
        throw new RangeError("所选单元不在当前矩阵中");
      }
      const value = chosen.values[row][col];
      const source = "第 " + (row+1) + " 个词元“" + label(tokens[row]) + "”";
      const item = "第 " + (col+1) + " 个分量";
      switch (layerIndex) {
        case 0:
          return {
            equation: add(trace.embeddings[row][col],trace.positions[row][col],value),
            detail:source+"的词表编号是 "+trace.ids[row]+"。取该词元的嵌入与该位置的向量，把各自的"+item+"相加。"
          };
        case 1: {
          const norm=trace.normalized[row], weights=model.projectionWeights[key];
          const head=norm[0]*weights[0][col];
          const tail=norm.slice(1).reduce((total,v,i)=>total+v*weights[i+1][col],0);
          return {
            equation: "("+number(norm[0])+") × ("+number(weights[0][col])+") "+(tail<0?"− ":"+ ")+number(Math.abs(tail))+" ≈ "+number(value),
            detail:source+"的归一化行向量与 "+key+" 投影矩阵的第 "+(col+1)+" 列做点积。式中展开首项（约 "+number(head)+"），其余 "+(d-1)+" 项合并显示。"
          };
        }
        case 2: {
          if (col > row) return {
            equation:"j > i  ⇒  Mᵢⱼ = −∞  ⇒  Aᵢⱼ = 0",
            detail:source+"只能读取第 1 至第 "+(row+1)+" 个位置。第 "+(col+1)+" 列“"+label(tokens[col])+"”位于其后，遮罩使这条连接的权重恰好为零。"
          };
          const {term,max}=softmaxTerm(trace.scores[row].slice(0,row+1),col);
          return {
            equation:term+" ≈ "+number(value),
            detail:source+"从位置 "+(col+1)+"“"+label(tokens[col])+"”取值的权重为 "+percent(value)+"。匹配分数 "+number(trace.scores[row][col])+" 先减去本行可见的最大分数 "+number(max)+"，再取指数并归一化。"
          };
        }
        case 3:
          return {
            equation:add(trace.inputs[row][col],trace.projectedAttention[row][col],value),
            detail:source+"原输入的"+item+"，加上这一行汇集值向量并经过输出投影后得到的同一分量。"
          };
        case 4:
          return {
            equation:"max(0, "+number(trace.expanded[row][col])+") ≈ "+number(value),
            detail:source+"的前馈中间层有 24 个分量。所选分量在归一化与线性展开后为 "+number(trace.expanded[row][col])+"，ReLU 将负值置零，正值原样通过。"
          };
        case 5:
          return {
            equation:add(trace.attentionResidual[row][col],trace.mlpUpdate[row][col],value),
            detail:source+"的"+item+"。将第一次残差的这个数与前馈投影算出的同分量更新相加。"
          };
        case 6: {
          const {term,max}=softmaxTerm(trace.logits,col);
          return {
            equation:term+" ≈ "+number(value),
            detail:"末位置“"+label(tokens[last])+"”之后接“"+label(model.vocab[col])+"”的概率为 "+percent(value)+"。候选分数 "+number(trace.logits[col])+" 减去词表最高分 "+number(max)+" 后取指数，分母汇总全部 "+model.vocab.length+" 个候选。"
          };
        }
      }
    }
    return {trace,layers,inspect};
  }
  globalThis.SpaceTrace = {build};
})();
