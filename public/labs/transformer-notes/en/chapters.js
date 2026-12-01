/* Chapters are coupled to the dimensions and forward pass of the bundled trained decoder. */
globalThis.AtlasChapters = [
  {
    name: "The forward pass", english: "Architecture", title: "How does a sentence become a prediction?",
    intro: "Imagine leaving home in the rain. Someone says, “Remember to bring your …” How does a model assign a probability to “umbrella”? We will follow one prediction from the input tokens to the output distribution. The model in these notes was trained on Chinese sentences. English glosses identify its original tokens throughout the experiments.",
    sections: [
      {heading: "What probability are we estimating?", html: "<p>Write the tokens in order as x₁, x₂, and so on. In our example the sixth token means “bring.” We can now ask: given these six tokens, what is the probability that token seven means “umbrella”? In conditional probability notation, the known tokens appear to the right of the vertical bar. Several continuations make sense, and the model assigns a probability to each candidate.</p>"},
      {heading: "Follow the data through three steps", html: "<p>First, replace the tokens with IDs and look up six rows of numbers, one per position. Second, self-attention lets each row gather information from the positions available to it. A feed-forward network then processes each row. Third, use the last row to score all 22 vocabulary entries and convert the scores to probabilities. Once we append a token, it becomes part of the evidence for the next prediction.</p>"},
      {heading: "Which Transformer are we studying?", html: "<p>The original 2017 Transformer translated text. Its encoder could read the entire source sentence. Its decoder read the translation so far and used cross-attention to consult the encoder. GPT-style language models use a decoder-only architecture. The prompt and its continuation form a single sequence, and causal self-attention governs the flow of information. Our teaching model follows that design with one block and one attention head.</p><div class=arch-compare><div><strong>Original architecture · translation</strong><p>Source sentence → encoder → a representation at each source position</p><p>Translation so far → masked self-attention → cross-attention to the encoded source → feed-forward network → next target token</p></div><div><strong>Our architecture · continuation</strong><p>Prompt and generated tokens → masked self-attention → feed-forward network → next token</p></div></div><p>Encoder self-attention can read in both directions across the source. In decoder cross-attention, a target-side representation supplies the query, while encoder outputs supply the keys and values. Each target position gets a row of weights over source positions, even when the two sentences have different lengths. Chapter 5 adds the normalization and residual connections omitted from this diagram.</p>"},
      {heading: "Why two successive tokens require two probabilities", html: "<p>After the first six tokens, producing “umbrella” followed by a period takes two steps. Multiply the probability of “umbrella” by the probability of a period given that “umbrella” has now appeared. This gives the conditional probability of that ordered pair. To describe a continuation that ends there, also multiply by the conditional probability of the end token.</p>"}
    ],
    formula: "p(x₇, x₈ ∣ x₁,…,x₆) = p(x₇ ∣ x₁,…,x₆) · p(x₈ ∣ x₁,…,x₇)",
    notation: "xᵢ is the token at position i. The chain rule of probability gives the product above. The second factor conditions on one more token than the first.",
    question: "If we change “rain” to “cold,” must the ID of “bring” also change for the prediction to change?",
    answer: "“Bring” keeps its ID. Information from earlier positions changes the representation at the last position, which can change the next-token probabilities.",
    refs: [1,2]
  },
  {
    name: "Tokens and embeddings", english: "Representation", title: "How can numbers represent a token and its position?",
    intro: "A dictionary gives “bring” a stable entry. The sentence determines which other words matter to it. The first step is to build a numerical record at each position.",
    sections: [
      {heading: "Split the text and look up the IDs", html: "<p>This tokenizer reads Chinese text from left to right and takes the longest matching vocabulary entry. The example splits into 下雨 / 了 / ， / 出门 / 记得 / 带. The labels in the diagrams are “rain / now / , / go out / remember / bring.” Here “now” loosely glosses a change-of-state particle. Even punctuation occupies a position. IDs are lookup keys: adjacent IDs 4 and 5 need not have related meanings. Larger models often learn a subword vocabulary, so token boundaries depend on the tokenizer.</p>"},
      {heading: "Read a matrix like a data table", html: "<p>A vector is an ordered list of numbers. We write each token as a row of 12 numbers. Stacking six rows gives a 6 × 12 matrix. The token embedding table E has 22 rows, one per ID. Training adjusts the 12 coordinates together. An individual coordinate rarely has a simple semantic label of its own.</p>"},
      {heading: "Add token identity and position", html: "<p>The model also has a 16 × 12 position table P. At position six, take the embedding row for “bring” and row six of P. Add the first entries, then the second entries, and so on. The resulting 12 numbers carry both kinds of information into later computations. These are learned absolute position embeddings. The original Transformer used sine and cosine functions for its principal positional encoding.</p>"},
      {heading: "From looking up a row to multiplying by a matrix", html: "<p>The next chapter multiplies a row vector by a matrix. Each matrix column defines one weighting rule. Multiply its 12 coefficients by the corresponding input coordinates and sum the products to get one output coordinate. All positions can share that rule because their representations have the same width.</p>"}
    ],
    formula: "Xᵢ = E[id(xᵢ)] + Pᵢ",
    notation: "Xᵢ is input row i. The token ID selects a row of E, and the sequence position selects a row of P. Both rows contain 12 numbers.",
    question: "If “bring” appears twice in one sentence, what will the two occurrences share?",
    answer: "They share a token ID and an embedding row. They use different position rows and encounter different visible prefixes in later layers.",
    refs: [1,2]
  },
  {
    name: "Queries, keys and values", english: "Query · Key · Value", title: "How does one position read information from another?",
    intro: "A researcher might match a question to a library index, then retrieve material from the matching sources. Attention makes both operations numerical: it learns how to match positions and what to retrieve from them.",
    sections: [
      {heading: "One representation, three roles", html: "<p>Normalize the input at each position, then multiply it by three learned matrices W<sub>Q</sub>, W<sub>K</sub>, W<sub>V</sub> to obtain a query q, a key k and a value v. The query and key determine a match. The value carries the information that the match allows through. These names describe operations on numbers. The model receives no written instruction to look for the weather.</p>"},
      {heading: "How does a dot product score a pair of positions?", html: "<p>Choose a query position i and a source position j. Multiply matching coordinates of qᵢ and kⱼ and add the 12 products. Positive and negative products can reinforce or cancel each other. Interpret a score relative to the other sources for the same query. Six queries compared with six keys give a 6 × 6 score matrix.</p>"},
      {heading: "Why divide by the square root of the dimension?", html: "<p>If the product terms are approximately independent, centered and have similar variances, their sum varies more as the number of terms grows. Dividing the dot product by the square root of the key dimension keeps dimension alone from driving the exponential in softmax to extremes. Here the divisor is √12. This argument motivates the scaling even though trained coordinates can be correlated.</p>"},
      {heading: "How do several heads produce one result?", html: "<p>One head computes a set of weights and uses them to sum value vectors across positions. In multi-head attention, several sets of projections do this in parallel. Concatenate the head outputs side by side and multiply by the output matrix W<sub>O</sub>. Each head can learn a different way to match positions. Our single-head experiment lets you inspect every weight and its role in one weighted sum.</p>"}
    ],
    formula: "sᵢⱼ = (qᵢ · kⱼ) / √dₖ",
    notation: "sᵢⱼ scores a source j for a query i before masking. The dot denotes a sum of coordinate-wise products. dₖ is the number of key coordinates per head.",
    question: "If two visible sources have equal scores for the same query, do they supply identical information?",
    answer: "Their attention weights are equal. The value vectors may differ, so the weighted vectors they contribute can differ as well.",
    refs: [1]
  },
  {
    name: "Causal attention", english: "Causal Attention", title: "How can a position read the past and exclude the future?",
    intro: "When predicting “umbrella,” the model can already read “bring.” When predicting “bring,” it cannot read “umbrella” in advance. A causal mask enforces that ordering in every row of attention.",
    sections: [
      {heading: "Read one attention row from left to right", html: "<p>Choose the query by row and the source by column. If j exceeds i, source j lies in the future for query i. The model masks that cell before normalizing the scores. The first row can read only itself. The last row can read every position present. The diagonal stays visible because the input token at the current position is already known when predicting its successor.</p>"},
      {heading: "Turn visible scores into mixing weights", html: "<p>Exponentiate each visible score and divide by the sum of those exponentials in the same row. This is softmax. The visible weights are positive and sum to one. Equivalently, add negative infinity to future scores so their exponentials are zero. Software can also normalize only the visible entries and fill the rest with zero. Setting a future score to zero before exponentiating would give exp(0) = 1, allowing it to receive weight.</p>"},
      {heading: "How does a row of weights become a representation?", html: "<p>Multiply each source’s entire value vector by its weight, then sum coordinate by coordinate. Six input rows thus produce one mixture of 12 numbers at the chosen query. The heatmap shows mixing weights for this pass. The directions of the value vectors, the output projection and later nonlinear operations also shape the eventual prediction.</p>"},
      {heading: "What does “causal” mean here?", html: "<p>At each position the model can use only the inputs already available in sequence order. This lets us compute many positions together in one matrix while respecting each prediction’s information boundary. A dark attention cell by itself establishes neither causation in the outside world nor a token’s total contribution to the answer.</p>"}
    ],
    formula: "A = softmax<sub>row</sub>(QK<sup>⊤</sup>  / √dₖ + M),   C = AV",
    notation: "The transpose ⊤ lets every query row meet every key row. M is zero at visible locations and −∞ in the future. Here A is 6 × 6. Both V and the mixture C are 6 × 12.",
    question: "If we append “umbrella” and run the model again, does the old row for “bring” change?",
    answer: "Its earlier tokens and position IDs are unchanged. The new future column is masked, so its visible weights, mixture and later representation stay the same. Use the new “umbrella” row to predict the following token.",
    refs: [1,4]
  },
  {
    name: "Inside a block", english: "Transformer Block", title: "How does the mixture become a new representation?",
    intro: "Attention moves information between positions. The block must also add that information to the existing representation and combine coordinates at each position into new features.",
    sections: [
      {heading: "Keep the scale of each row under control", html: "<p>Layer normalization, or LayerNorm, operates on the 12 coordinates of one position. Subtract the row mean, divide by the square root of the row variance plus a small constant, and apply a learned scale and offset per coordinate. Each position has its own mean and variance. Our model normalizes at the entrance to each sublayer, a design called Pre-LN. The original 2017 architecture normalized after residual addition, called Post-LN.</p>"},
      {heading: "Residual addition keeps a direct path open", html: "<p>Multiply the attention mixture C by the output matrix W<sub>O</sub> to project it into the 12-dimensional input space. Add it to the existing representation X to obtain R. The shapes must match. The sublayer can learn a small update while earlier information travels along the addition path. During differentiation, the addition also gives gradients a direct path back.</p>"},
      {heading: "What does the feed-forward network do?", html: "<p>Normalize R and multiply by the first matrix to expand each row from 12 to 24 coordinates. ReLU sets negative entries to zero and retains positive entries. A second matrix projects back to 12 coordinates, then we add R. Without the nonlinearity, the two linear maps could collapse into one. All positions share the feed-forward parameters, and each row is processed independently. Attention handled communication between rows.</p>"},
      {heading: "From one block to many", html: "<p>Our model applies a final LayerNorm before reading out vocabulary scores. A deeper model first passes the block output to the next block, usually with its own learned parameters. Later queries, keys and values therefore come from representations that already include context. Heads work in parallel within a block. Blocks update the representations in sequence.</p>"}
    ],
    formula: "R = X + CW<sub>O</sub><br>H = R + ReLU(LN₂(R)W₁)W₂",
    notation: "C is the attention mixture computed from LN₁(X). W₁ is 12 × 24 and W₂ is 24 × 12. X, R and H have the same shape. H feeds the next block or the final normalization.",
    question: "If one token changes, where can the change first reach other positions?",
    answer: "Later positions that can see it may receive the change through attention. The feed-forward network then processes their updated rows. Sharing feed-forward parameters across rows does not by itself carry an input change from one row to another.",
    refs: [1,3]
  },
  {
    name: "Decoding and generation", english: "Decoding", title: "How do 22 scores become one next token?",
    intro: "The last position now has a context-dependent row of numbers. The output layer maps that row back to vocabulary entries, and a decoding rule selects the token that appears in the sequence.",
    sections: [
      {heading: "From one position to the whole vocabulary", html: "<p>Apply the final LayerNorm to the last position and multiply by a 12 × 22 output matrix. Each column corresponds to one candidate. The 22 resulting scores, called logits, can be positive or negative. Softmax converts them into probabilities over vocabulary entries. Attention used the same mathematical operation over source positions instead.</p>"},
      {heading: "Two ways to use the same scores", html: "<p>Greedy decoding always takes the most probable token. Sampling draws from the whole distribution, so less likely tokens can appear. Temperature τ is a positive decoding parameter. Divide logits by τ before exponentiation. Below 1, this amplifies differences and concentrates the distribution. Above 1, it flattens it. Positive temperatures preserve rank, so a unique greedy choice stays the same.</p>"},
      {heading: "Why are a period and an end token separate steps?", html: "<p>A period is ordinary punctuation. Another sentence can follow it. The end token is a learned candidate that signals completion when selected. Software can also stop at a length limit. Every added token changes the prefix used for the next prediction. Choosing the locally most likely token at each step need not yield the sequence with the highest joint probability.</p>"},
      {heading: "How do larger systems avoid repeated work?", html: "<p>With fixed parameters, positions and a causal mask, appending a token leaves past keys and values unchanged at every layer. An inference system can cache them, compute only the new position, and use its query to match cached keys and weight the values. This key/value cache trades memory for less recomputation. Our demonstration recomputes the current prefix so each step is available for inspection.</p>"}
    ],
    formula: "p(v ∣ x₁,…,xₙ; τ) = exp(zᵥ / τ) / ∑ᵤ exp(zᵤ / τ)",
    notation: "zᵥ is the score of candidate v. The denominator sums over the vocabulary. At τ = 1 we recover the original model probabilities. Other positive temperatures give an adjusted distribution for sampling.",
    question: "Will increasing temperature produce varied continuations if you always choose the most probable token?",
    answer: "With a unique maximum, the choice stays the same. Scaling by a positive temperature and exponentiating preserve the ordering. Sample from the adjusted probabilities to obtain variation.",
    refs: [1,2]
  },
  {
    name: "The training objective", english: "Learning Objective", title: "Where do the numbers in the matrices come from?",
    intro: "During generation, learned parameters score the candidates. During training, an example also tells us what actually followed each position, giving us something against which to compare the prediction.",
    sections: [
      {heading: "Shift the sequence by one position", html: "<p>Take “rain / now / , / go out / remember / bring / umbrella / . / end.” Inputs run from “rain” to the period. Targets run from “now” to “end.” Pair them position by position: the target after “bring” is “umbrella.” Even after an incorrect prediction, the next training position receives the reference prefix. This is teacher forcing. A causal mask preserves each row’s prefix when the entire example is processed in parallel.</p>"},
      {heading: "Measure the probability given to the observed successor", html: "<p>Look up the target’s probability p among the 22 candidates and take its negative natural logarithm. When p is close to one, the loss at this position is near zero. An extremely unlikely target gives a large loss. Average over valid target positions to obtain the batch cross-entropy. Padding used to align different lengths is excluded from the average.</p>"},
      {heading: "How can backpropagation change the next prediction?", html: "<p>The chain rule propagates derivatives of the loss through the scores and back to each learned parameter. For one position’s unaveraged loss, the gradient of the target logit is p − 1. Each other logit has gradient equal to its own probability. The optimizer combines gradients across positions to update shared parameters. One update can change predictions for many sentences.</p>"},
      {heading: "How this teaching model was trained", html: "<p>The Chinese training set combines three weather conditions, three openings, three middle phrases and three objects per condition, giving 81 distinct sentences. Repeating the object choices in a 7:3:2 ratio gives 324 training examples. Each of 1,000 Adam updates used 36 examples drawn with replacement, with random seed 1903. The learning rate was 0.008 for updates 1–499 and 0.003 thereafter. The lab evaluates the trained model on the chosen example to show how well its distribution fits that sentence.</p>"}
    ],
    formula: "ℒ = −(1/N) ∑ᵢ ln p<sub>θ</sub>(yᵢ ∣ x₁,…,xᵢ)",
    notation: "yᵢ is the observed token after input position i. θ denotes the model parameters, and N counts valid targets. Training updates θ. Generation and the experiments here hold it fixed.",
    question: "“Umbrella” ranks first, but the example says “raincoat.” Which probability determines the loss at this position?",
    answer: "Take the negative natural logarithm of the probability assigned to “raincoat.” Raising the reference target’s probability lowers its loss even when the top-ranked prediction stays the same.",
    refs: [2]
  },
  {
    name: "Interpretation and limits", english: "Interpretation", title: "Which conclusions travel beyond this model?",
    intro: "Some observations describe this particular model. Other results follow from the architecture and apply much more broadly. Begin with a comparison in which only one input changes.",
    sections: [
      {heading: "Choose one candidate and compare its probabilities", html: "<p>Keep the suffix “now / , / go out / remember / bring” and replace “rain” with “cold.” Sequence length, later token IDs and position IDs stay fixed. Keep parameters and temperature fixed too, then track “umbrella” in both runs. Its probability can change even if the top-ranked candidate does not. Looking at the whole distribution reveals more than recording the winner alone.</p>"},
      {heading: "Distinguish an output change from an explanation of its mechanism", html: "<p>The substitution measures the effect of that specific change on the fixed model. An attention cell tells us how heavily this head mixed a source on that pass. Even a source with a small weight may carry a value vector strongly aligned with an output direction. To locate a mechanism, intervene on an internal representation and check whether the resulting output changes as predicted.</p>"},
      {heading: "What can a model probability establish?", html: "<p>The examples deliberately pair weather and objects at different frequencies. The training objective rewards a high probability for the corresponding continuations. The model needs no measurement of actual weather. A high probability means the model is likely to generate that candidate under this prefix. A high score on a training example alone gives no guarantee about a new task, wording or population.</p>"},
      {heading: "From teaching scale to research scale", html: "<p>The causal mask, weighted reads and token-by-token factorization express general computational relationships. The 22-entry vocabulary, width of 12, single head, single block and 16-position limit are choices for this model. Larger systems may change position representations, normalization and feed-forward functions. Full attention considers n × n position pairs for a sequence of length n. A causal mask retains the lower triangle. This growth helps explain the cost of long contexts in compute and storage.</p>"}
    ],
    formula: "Δp(v) = p(v | changed prefix) − p(v | original prefix)",
    notation: "Track the same candidate v at the same temperature in both runs. If probabilities are expressed as percentages, report their difference in percentage points.",
    question: "A substitution changes the probability of “umbrella.” Does that identify the attention connection responsible?",
    answer: "The comparison measures the total effect of the input change on the output. Tracing it to a particular internal connection also requires examining value vectors, residual paths, feed-forward operations and the output projection, then testing the proposed paths with targeted interventions.",
    refs: [1,4]
  }
];
