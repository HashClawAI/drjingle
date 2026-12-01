/* Stage matrices and numerical explanations for a single decoder block. */
(() => {
  "use strict";
  const model = globalThis.WordModel;
  const tensor = (key, label, values) => ({key, symbol: key, label, values});
  const label = token => token === model.eos ? "end token" : token;

  function number(x) {
    if (x === 0) return "0";
    if (Math.abs(x) < 0.0001) return x.toExponential(2);
    return Number(x.toFixed(4)).toString();
  }
  function percent(x) {
    return x > 0 && x < 0.0001 ? "below 0.01%" : (x * 100).toFixed(2) + "%";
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
        name:"Token embedding", short:"Input representation", english:"Token embedding", color:"#88dfc1",
        description:"Add each token embedding to its position embedding. This forms the first matrix passed into the model, with one row per position and one column per coordinate.",
        formula:"Xᵢ = E[idᵢ] + Pᵢ",
        tensors:[tensor("X","Input representation",trace.inputs)]
      },
      {
        name:"Q, K and V", short:"Queries, keys and values", english:"QKV projection", color:"#89c4f4",
        description:"Apply LayerNorm at each position, then project to three matrices. Queries and keys determine match scores. Values supply the information to be mixed.",
        formula:"Q = LN(X)WQ, K = LN(X)WK, V = LN(X)WV",
        tensors:[tensor("Q","Query",trace.queries),tensor("K","Key",trace.keys),tensor("V","Value",trace.values)]
      },
      {
        name:"Causal attention", short:"Attention", english:"Causal attention", color:"#c4abfa",
        description:"Rows identify the positions reading information. Columns identify the sources. Mask future positions to the right, then turn each row’s visible scores into weights.",
        formula:"A = row_softmax(QKᵀ / √12 + M)",
        tensors:[tensor("A","Attention weight",trace.attention)]
      },
      {
        name:"Attention residual", short:"Residual", english:"Attention residual", color:"#efc387",
        description:"Weight and sum the value vectors for each row. Apply the output projection and add the update to the original input.",
        formula:"R = X + (AV)Wₒ",
        tensors:[tensor("R","First residual addition",trace.attentionResidual)]
      },
      {
        name:"Feed-forward activation", short:"Feed-forward activation", english:"Feed-forward activation", color:"#e4a2c5",
        description:"Each position uses the same learned parameters independently. Normalize, expand from 12 to 24 coordinates, then use ReLU to set negative entries to zero.",
        formula:"F = ReLU(LN(R)W₁)",
        tensors:[tensor("F","Intermediate activations",trace.activated)]
      },
      {
        name:"Block output", short:"Block output", english:"Block output", color:"#8eced4",
        description:"Project the 24 activations back to 12 coordinates and add the first residual. This matrix holds the output of the entire block.",
        formula:"H = R + FW₂",
        tensors:[tensor("H","Second residual addition",trace.hidden)]
      },
      {
        name:"Vocabulary probabilities", short:"Output probabilities", english:"Output probabilities", color:"#f5a491",
        description:"Normalize the final position’s representation and score the vocabulary. Softmax converts scores to next-token probabilities, with one column per candidate.",
        formula:"p = softmax(LN(H_last)Wᵤ)",
        tensors:[tensor("p","Original vocabulary probabilities",[trace.positionProbabilities[last]])]
      }
    ];

    function inspect(layerIndex,key,row,col) {
      const chosen = layers[layerIndex]?.tensors.find(t => t.key === key);
      if (!chosen || !Number.isInteger(row) || !Number.isInteger(col) || chosen.values[row]?.[col] === undefined) {
        throw new RangeError("Selected cell is outside the current matrix");
      }
      const value = chosen.values[row][col];
      const source = "Position " + (row+1) + " · “" + label(tokens[row]) + "”";
      const item = "coordinate " + (col+1);
      switch (layerIndex) {
        case 0:
          return {
            equation: add(trace.embeddings[row][col],trace.positions[row][col],value),
            detail:source+" has vocabulary ID "+trace.ids[row]+". Take its embedding and position vector and add their entries at "+item+"."
          };
        case 1: {
          const norm=trace.normalized[row], weights=model.projectionWeights[key];
          const head=norm[0]*weights[0][col];
          const tail=norm.slice(1).reduce((total,v,i)=>total+v*weights[i+1][col],0);
          return {
            equation: "("+number(norm[0])+") × ("+number(weights[0][col])+") "+(tail<0?"− ":"+ ")+number(Math.abs(tail))+" ≈ "+number(value),
            detail:source+" uses the dot product of its normalized row with the "+key+" projection matrix at column "+(col+1)+". The first product is approximately "+number(head)+". The remaining "+(d-1)+" products are grouped."
          };
        }
        case 2: {
          if (col > row) return {
            equation:"j > i  ⇒  Mᵢⱼ = −∞  ⇒  Aᵢⱼ = 0",
            detail:source+" can read positions 1 through "+(row+1)+". Column "+(col+1)+"  holds “"+label(tokens[col])+",” a future token, so its connection has exactly zero weight."
          };
          const {term,max}=softmaxTerm(trace.scores[row].slice(0,row+1),col);
          return {
            equation:term+" ≈ "+number(value),
            detail:source+" reads from position "+(col+1)+"“"+label(tokens[col])+"” with weight "+percent(value)+". Subtract the largest visible score from the match score "+number(trace.scores[row][col])+" (the row maximum is "+number(max)+"), then exponentiate and normalize."
          };
        }
        case 3:
          return {
            equation:add(trace.inputs[row][col],trace.projectedAttention[row][col],value),
            detail:source+" uses input"+item+" plus the matching coordinate of the projected value mixture."
          };
        case 4:
          return {
            equation:"max(0, "+number(trace.expanded[row][col])+") ≈ "+number(value),
            detail:source+" has 24 feed-forward coordinates. After normalization and linear expansion, the selected coordinate is "+number(trace.expanded[row][col])+". ReLU passes positive entries and sets negative entries to zero."
          };
        case 5:
          return {
            equation:add(trace.attentionResidual[row][col],trace.mlpUpdate[row][col],value),
            detail:source+" at "+item+". Add this entry of the first residual to the matching feed-forward update."
          };
        case 6: {
          const {term,max}=softmaxTerm(trace.logits,col);
          return {
            equation:term+" ≈ "+number(value),
            detail:"Final token “"+label(tokens[last])+"” assigns “"+label(model.vocab[col])+"” a probability of "+percent(value)+". Exponentiate the candidate logit "+number(trace.logits[col])+" after subtracting the largest logit "+number(max)+". The denominator sums over all "+model.vocab.length+" candidates."
          };
        }
      }
    }
    return {trace,layers,inspect};
  }
  globalThis.SpaceTrace = {build};
})();
