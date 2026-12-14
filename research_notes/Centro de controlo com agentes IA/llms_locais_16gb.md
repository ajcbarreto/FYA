# Local open-weight LLMs and runtimes for a 16 GB RAM desktop (state of play: 14 December 2026)

> **Method caveat (read first).** In this session direct page fetching was blocked for almost every host (huggingface.co, arxiv.org, docs.ollama.com, unsloth.ai, artificialanalysis.ai, toolhalla.ai, etc. — only docker.com could be fetched). Nearly all findings below therefore come from **web-search result summaries**, not from reading the full primary page. URLs are the pages the search engine attributed each fact to. Numbers should be re-checked on the primary page before being printed in a final report. Items marked **[single source]**, **[vendor]**, **[estimate]** or **[>6 mo]** carry extra risk. Anything dated before ~June 2026 is flagged as possibly superseded.

---

## 1. Which open-weight models (released up to Dec 2026) fit in roughly 8–11 GB of usable memory?

### Takeaway
For a 16 GB machine the practical ceiling is still a ~4–14B dense model at 4-bit (5–8 GB file); the consensus default is **Qwen3.5-9B** (Mar 2026, Apache 2.0, ~6.6 GB Q4_K_M) with **Gemma 4 12B** (Jun 2026, Apache 2.0, ~6.9–7.7 GB Q4_K_M) as the main alternative, and 2–4B models (Qwen3.5-4B, Gemma 4 E4B, LFM3-1.7B, Granite 4.1 3B, Nanbeige4.3-3B) for fast routing/classification. The newest headline releases of late 2026 (Qwen4-35B-A3B, Inkling 2 Mini, Muse Glimmer-30B, Qwen3.6/3.8-27B) are 26–35B models that need 22–32 GB and do **not** fit comfortably in 16 GB RAM without a GPU or aggressive low-bit/mmap tricks.

### Cited Findings

**General sizing guidance (2026 guides)**
- Current guides agree that a 16 GB machine works best with 7–9B models at 4-bit quantization; ModelGrep's July 2026 guide names Qwen3.5-9B the best pick for 16 GB RAM — [ModelGrep](https://modelgrep.com/best-local-llm/16gb-ram); PromptQuorum (updated July 2026) recommends a Qwen3-class 8B at Q4_K_M for a 16 GB laptop without discrete GPU — [PromptQuorum](https://www.promptquorum.com/prompt-bites/best-local-llm-16gb-ram-laptop)
- One guide lists Qwen3.5-9B at 7.4 GB with Q6_K for 16 GB RAM setups and Gemma 4 12B at "16GB min · Q4_K_M · 8.2GB"; another says "autonomous agents still need 24GB+ for long runs" — [openclawdc](https://www.openclawdc.com/blog/best-local-llms-16gb-ram/), [atomic.chat](https://atomic.chat/blog/guides/best-local-llm-16gb)

**Qwen (Alibaba)**
- Qwen3.5 Small series (0.8B, 2B, 4B, 9B dense) released 2 March 2026; all Apache 2.0, 262K context, native vision; native weights BF16 — [Artificial Analysis, 5 Mar 2026](https://artificialanalysis.ai/articles/qwen3-5-small-models), [RITS summary](https://rits.shanghai.nyu.edu/ai/qwen-3-5-small-models-9b-parameters-that-beat-120b/) **[>6 mo]**
- Memory at 4-bit: 9B ≈ 6 GB, 4B ≈ 3 GB, 2B and 0.8B < 2 GB — [RITS summary](https://rits.shanghai.nyu.edu/ai/qwen-3-5-small-models-9b-parameters-that-beat-120b/)
- Ollama `qwen3.5:9b` default (Q4_K_M) is ~6.6 GB; BF16 is 19 GB; tagged vision, tools, thinking — [Ollama library](https://ollama.com/library/qwen3.5:9b)
- Artificial Analysis Intelligence Index (March 2026 version) for reasoning variants: 9B = 32, 4B = 27, 2B = 16, 0.8B = 9; **hallucination rate 80–82% on AA-Omniscience for 4B and 9B** — [Artificial Analysis](https://artificialanalysis.ai/articles/qwen3-5-small-models)
- VentureBeat headline claim: Qwen3.5-9B "beats OpenAI's gpt-oss-120B" on Alibaba's benchmarks — [VentureBeat](https://venturebeat.com/technology/alibabas-small-open-source-qwen3-5-9b-beats-openais-gpt-oss-120b-and-can-run) **[vendor benchmarks]**
- Thinking-mode default is reported inconsistently: Unsloth docs say Qwen3.5 Small models disable thinking by default — [Unsloth](https://unsloth.ai/docs/models/qwen3.5); the HF model card text says Qwen3.5 models operate in thinking mode by default — [HF unsloth/Qwen3.5-9B-GGUF](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF)
- Qwen3.6 open weights exist only as 35B-A3B and 27B (no 9B/14B found) — [HF unsloth/Qwen3.6-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen3.6-35B-A3B-GGUF), [HF unsloth/Qwen3.6-27B-GGUF](https://huggingface.co/unsloth/Qwen3.6-27B-GGUF); a Qwen3.8 27B is also referenced — [computingforgeeks](https://computingforgeeks.com/qwen4-vs-qwen3-8-27b/)
- **Qwen4-35B-A3B** released 4 December 2026 (Apache 2.0, text+image+video in, MoE 35B total / ~3B active), first open Qwen4 model; "wider Qwen4 open model series is on its way" with no sizes/dates — [The New Stack](https://thenewstack.io/alibaba-qwen4-open-weights/), [Qwen4 README](https://raw.githubusercontent.com/QwenLM/Qwen4/main/README.md)
- Qwen4-35B-A3B Q4_K_M GGUF is 30.64 GiB — [toolhalla weekly, 4 Dec 2026](https://toolhalla.ai/blog/this-week-in-local-ai-2026-12-04); LM Studio: "To run the smallest Qwen4, you need at least 22 GB of RAM" — [LM Studio](https://lmstudio.ai/models/qwen4-35b-a3b)

**Gemma (Google)**
- Gemma 4 released 2 April 2026 under **Apache 2.0** (change from the old Gemma licence): E2B, E4B (edge, 128K context), 26B MoE (3.8B active) and 31B dense (256K context) — [Google blog](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/), [eWeek](https://www.eweek.com/news/google-gemma-4-apache-2-open-models/) **[>6 mo]**
- **Gemma 4 12B "Unified"** released 3 June 2026: dense, encoder-free multimodal (text, vision, native audio input), aimed at laptops with ≥16 GB RAM — [Google release log](https://ai.google.dev/gemma/docs/releases?hl=en), [Google blog](https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemma-4-12B/?linkId=62162430), [Android Authority](https://androidauthority.com/google-gemma-4-12b-multimodal-ai-model-3674379); 256K context and Apache 2.0 per a secondary guide — [Apidog](https://apidog.com/kr/blog/what-is-gemma-4-12b/)
- File sizes at Q4_K_M: Gemma 4 E4B 5.34–5.41 GB (Ollama packaging 6.6 GB); Gemma 4 12B 6.87–7.66 GB depending on repo — [HF AtomicChat/gemma4-e4b-it-GGUF](https://huggingface.co/AtomicChat/gemma4-e4b-it-GGUF), [HF bartowski/gemma-4-12B-it-GGUF](https://huggingface.co/bartowski/gemma-4-12B-it-GGUF)
- Google's own weight sizes for 12B as reported: 26.7 GB BF16, 13.4 GB SFP8, 6.7 GB Q4_0 before context overhead; Unsloth: 12B needs ~7–8 GB at 4-bit, E2B/E4B run in ~5 GB — [dev.to "is 16 GB enough?"](https://dev.to/creeta/gemma-4-12b-skips-the-audio-encoder-is-16-gb-enough-3mmp), [Unsloth Gemma 4](https://unsloth.ai/docs/models/gemma-4.md)
- Gemma 4 model card: out-of-the-box support for 35+ languages, pre-trained on 140+ — [Google model card](https://ai.google.dev/gemma/docs/core/model_card_4)
- Artificial Analysis (13 Apr 2026): Gemma 4 31B (Reasoning) = 39 and Gemma 4 26B A4B = 31 vs Qwen3.5 27B = 42 and Qwen3.5 35B A3B = 37 — these are all >16 GB-class models — [Artificial Analysis](https://artificialanalysis.ai/articles/sub-32b-open-weights)

**Mistral**
- Ministral 3 family (3B, 8B, 14B; Instruct and Reasoning variants; "2512" = Dec 2025), image understanding, Apache 2.0, official GGUFs — [Mistral docs](https://docs.mistral.ai/models/ministral-3-14b), [Mistral 3 announcement](https://mistral.ai/news/mistral-3), [HF mistralai GGUF](https://huggingface.co/mistralai/Ministral-3-14B-Instruct-2512-GGUF) **[>6 mo — ~12 months old]**
- LM Studio: Ministral 3 supports tool use, vision input, reasoning — [LM Studio blog](https://lmstudio.ai/blog/lmstudio-v0.3.33)

**IBM Granite / Liquid LFM / others (small tier)**
- IBM Granite 4.1 (late April 2026): dense 3B, 8B, 30B; the 8B matches or beats the older 32B-MoE Granite 4.0-H-Small on several benchmarks — [HF IBM blog](https://huggingface.co/blog/ibm-granite/granite-4-1), [RITS summary](https://rits.shanghai.nyu.edu/ai/ibm-releases-granite-4-1-dense-8b-matches-prior-32b-moe-flagship/) **[>6 mo]**
- A "Granite 4.2 3B" (August 2026) is mentioned by one blog only — [OrcaRouter](https://www.orcarouter.ai/blog/mobilellm-r2-vs-granite-4-2-3b) **[single source, unverified]**
- Liquid AI **LFM3** released 27 October 2026: six open-weight ~2B-class models from one LFM3-1.7B backbone (text, VL-2B, Audio-2B, Omni-2B, decision models); claims to beat predecessor LFM2.5-2.6B with 35% fewer parameters — [Liquid AI](https://www.liquid.ai/blog/lfm3), [MarkTechPost](https://www.marktechpost.com/2026/10/27/liquid-ai-lfm3-open-weight-2b-multimodal-models/)
- **Nanbeige4.3-3B** (4.17B total params, Apache 2.0, weights on HF 10 Dec 2026) scores 15 on the current Artificial Analysis Intelligence Index — "highest of any open weights model under 20B total parameters"; ahead of MiniCPM5-15B-A2.5B (11) and K2 Horizon 3.7B (8); uses 121k output tokens per task (verbose reasoning) — [Artificial Analysis, 9 Dec 2026](https://artificialanalysis.ai/articles/nanbeige4-3-3b-is-the-highest-scoring-open-weights-model-under-20b-total-parameters)
- On the same (current) index, Qwen4 35B A3B scores 25, Nanbeige4.3-33B 20, Inkling 2 Mini 20 — [Artificial Analysis](https://artificialanalysis.ai/articles/nanbeige4-3-3b-is-the-highest-scoring-open-weights-model-under-20b-total-parameters)
- OVHcloud "Olala-v1.0-mini-7A1B": 6.8B total / ~1B active MoE (Mamba-3 + attention hybrid), Apache 2.0, 32K context, "runs locally on 6 GB" — [AlphaSignal](https://alphasignal.ai/model/ovhcloud-s-olala-combines-mamba-3-and-attention-to-run-locally-on-6gb) **[single secondary source; release date 19 Nov 2026 per a search summary]**
- A 2026 roundup of small tool-calling models lists Gemma 4 E2B, Qwen3.5-4B, SmolLM3-3B, Phi-4-mini, Ministral 3 3B — [KDnuggets](https://www.kdnuggets.com/5-small-language-models-for-agentic-tool-calling)

**Microsoft Phi**
- No Phi-5 found. Latest is Phi-4-reasoning-vision-15B (4 March 2026, open-weight multimodal); Phi models are MIT-licensed — [RITS summary](https://rits.shanghai.nyu.edu/ai/microsoft-releases-phi-4-reasoning-vision-15b-small-model-big-vision/), [Microsoft Phi page](https://azure.microsoft.com/products/phi) **[>6 mo]**

**OpenAI gpt-oss-20b (Aug 2025)**
- Unsloth: for 6+ tokens/s with the dynamic 4-bit quant you need at least 14 GB of unified memory or system RAM — [Unsloth](https://unsloth.ai/docs/models/gpt-oss-how-to-run-and-fine-tune) **[>6 mo — 16 months old]**
- Micro Center test: a 16 GB Mac mini M4 was the slowest machine, ~12.9–17.8 tokens/s with slow first token; a desktop with 16 GB GPU reached ~29–32 tokens/s — [Micro Center](https://www.microcenter.com/site/mc-news/article/can-your-pc-run-gpt-oss-ai.aspx)
- One guide warns that without a small context setting gpt-oss-20b on a new GPU drops to ~9 tokens/s (the "128K context trap") — [dev.to](https://dev.to/jovan_chan_9500711396d4e6/gpt-oss-20b-for-local-ai-in-2026-225-toks-on-rtx-4090-the-128k-context-trap-and-which-gpu-you-53ij)

**Too large for 16 GB system RAM alone (relevant only with GPU or as upgrade targets)**
- Thinking Machines **Inkling 2 Mini** (20 Nov 2026, Apache 2.0, MoE 26.4B total / 3.4B active, up to 1M context): Q4_K_M 18.66 GB, IQ3_M 15.26 GB; official card recommends 32 GB memory — [LM Studio](https://lmstudio.ai/models/thinkingmachines/inkling-2-mini), [computingforgeeks](https://computingforgeeks.com/run-inkling-2-mini-locally/), [Let's Data Science](https://letsdatascience.com/news/thinking-machines-lab-releases-inkling-2-mini-an-open-weight-170080f4)
- Meta **Muse Glimmer-30B** (11 Aug 2026, Apache 2.0, agent-optimised): ~17 GB at 4-bit, 12–14 GB at 2-bit; "needs 24 GB VRAM"; LM Studio minimum 26 GB RAM — [gHacks](https://www.ghacks.net/2026/08/11/meta-releases-muse-glimmer-a-30-billion-parameter-open-weight-ai-model-that-runs-on-a-single-consumer-gpu/), [Unsloth](https://unsloth.ai/docs/models/muse-glimmer), [Notebookcheck](https://notebookcheck.net/meta-muse-glimmer-runs-offline-on-one-gpu-but-needs-24-gb-vram.1365512.0.html), [LM Studio](https://www.lmstudio.ai/models/muse-glimmer)
- PrismML **Ternary-Bonsai-27B** (derived from Qwen3.6-27B): ternary GGUF 7.17 GB (~1.71 bits/weight); 1-bit build ~3.9 GB; quality claims (~98% of FP16) come only from the vendor's own cards — no independent evaluation found — [HF prism-ml](https://huggingface.co/prism-ml/Ternary-Bonsai-27B-gguf), [HF 1-bit](https://huggingface.co/prism-ml/Bonsai-27B-mlx-1bit) **[vendor]**; one site ranks "Bonsai 27B" first for 16 GB RAM — [LocalClaw](https://localclaw.io/guides/best-local-llms-for-16gb-ram)

### Inferences
- **Shortlist for 16 GB (weights + context must stay ≤ ~8–11 GB):**

  | Model | Released | Licence | Q4-class file | Context (native) | Notes |
  |---|---|---|---|---|---|
  | Qwen3.5-9B | 2 Mar 2026 | Apache 2.0 | ~6.6 GB | 262K | vision; best-documented agent default; Ollama tool-call bugs reported (see §2) |
  | Gemma 4 12B Unified | 3 Jun 2026 | Apache 2.0 | ~6.9–7.7 GB | 256K (secondary) | vision + audio in; strongest multilingual pedigree |
  | Gemma 4 E4B | 2 Apr 2026 | Apache 2.0 | ~5.3–5.4 GB | 128K | weaker tool calling than bigger Gemma |
  | Qwen3.5-4B | 2 Mar 2026 | Apache 2.0 | ~3 GB | 262K | router/classifier tier |
  | AMALIA-9B (pt-PT) | Jun/Jul 2026 | Apache 2.0 | ~5.2–5.6 GB | 32K | pt-PT specialist (see §3) |
  | Ministral 3 8B / 14B | Dec 2025 | Apache 2.0 | not found | not found | European vendor; 12 months old |
  | Granite 4.1 8B / 3B | Apr 2026 | not confirmed here | not found | not found | enterprise/tool-calling focus |
  | LFM3-1.7B | 27 Oct 2026 | not confirmed here | not found (~1–1.5 GB expected) | not found | very fast, vendor claims strong BFCL |
  | Nanbeige4.3-3B | 10 Dec 2026 | Apache 2.0 | not found (~2.5–3 GB expected) | not found | days old; top AA score <20B; untested by community |

- The two Artificial Analysis data points are **not comparable**: in March 2026 Qwen3.5-9B scored 32, yet in December 2026 a score of 15 is called the best under 20B and Qwen4-35B-A3B scores only 25. The index was evidently re-based/re-versioned during 2026, so old and new scores must not be mixed in one table.
- As of mid-December 2026 there is **no Qwen4 small model and no Qwen3.6/3.8 small model**; Qwen3.5-9B (9 months old) remains the newest Qwen that fits 16 GB. A Qwen4 small series is announced but undated, so the recommendation may be superseded within weeks/months.
- Families the brief asked about that did not surface as competitive small models in late-2026 sources: DeepSeek distills (Jan 2025 vintage), SmolLM3 (2025), GLM and MiniMax (their open releases are large models), Llama (Meta's 2026 open release is the 30B Muse Glimmer, not a small Llama).
- Low-bit "big model in small file" options (Ternary-Bonsai-27B at 7.2 GB) are tempting for 16 GB but should be treated as experimental until independently benchmarked; they may also need a non-mainline llama.cpp build.

### Gaps
- Exact GGUF sizes for Ministral 3 (3B/8B/14B), Granite 4.1, LFM3, Nanbeige4.3-3B and Qwen3.5-4B at Q4_K_M were not retrievable (model pages could not be fetched).
- Licences for Granite 4.1 and LFM3 were not confirmed in this research (Granite has historically been Apache 2.0; LFM models have historically used Liquid's own licence — verify).
- Could not open LMArena or the Artificial Analysis small-model leaderboard directly; no current head-to-head ranking of Qwen3.5-9B vs Gemma 4 12B vs Ministral 3 14B on a single December 2026 index was found.
- No r/LocalLLaMA threads were returned by search; community sentiment is represented only via blogs/guides, many of them SEO-style.
- Release date of the OVHcloud Olala model and details of "K2 Horizon 3.7B" / "MiniCPM5-15B-A2.5B" local packaging not verified.

---

## 2. Which small models are reliable at tool/function calling and structured JSON?

### Takeaway
Small models are now dependable for **single tool calls and schema-constrained JSON** (especially with grammar/JSON-schema enforcement in the runtime), but reliability falls sharply on multi-tool chains and long-horizon planning; the Qwen family is the most consistently recommended for tool calling, while in 2026 a large share of "model failures" were actually **runtime template/parser bugs** (Ollama with Qwen3.5 and Gemma 4) — so the runtime/version matters as much as the model.

### Cited Findings

**Benchmarks**
- AgentFloor (arXiv 2605.00334, May 2026): 30-task deterministic benchmark, six tiers, 16 open-weight models from 0.27B to 32B vs GPT-5, 16,542 scored runs. Sub-5B models cleared an 80% reliability target on instruction following and single-tool use; for two-tool chains no open-weight model reached 80% (a 2B reached 70%); tiers C–E did not reach 60% zero-shot; long-horizon planning ≤16% pass for small *and* frontier models. Best open model gemma4:26b roughly matched GPT-5 on aggregate (+0.4 pts, 90% CI −4.0..+5.1). Roster included ministral-3:3b/8b/14b, gemma4:e4b, granite4:3b, qwen3.5:2b, gpt-oss:20b — [arXiv PDF](https://arxiv.org/pdf/2605.00334), [benchmarklist summary](https://benchmarklist.com/benchmarks/agentfloor/), [Moonlight review](https://www.themoonlight.io/de/review/agentfloor-how-far-up-the-tool-use-ladder-can-small-open-weight-models-go) **[>6 mo; figures from secondary summaries]**
- AgentFloor prompting effects: an explicit-submission prompt took one planning task from 0% to 100% for ministral-3:8b, but a plan/execute/submit decomposition prompt degraded performance (ministral-3:8b −33 points). Tools were abstract (no real APIs) — [benchmarklist summary](https://benchmarklist.com/benchmarks/agentfloor/)
- IBM-published BFCL v3 scores for Granite 4.1: 60.80 (3B), 68.27 (8B), 73.68 (30B) — [RITS summary](https://rits.shanghai.nyu.edu/ai/ibm-releases-granite-4-1-dense-8b-matches-prior-32b-moe-flagship/) **[vendor]**; independent informal test: Granite 4.1 8B got 11/12 tool-calling tasks vs 9/12 for the older 32B-MoE — [Towards AI](https://pub.towardsai.net/i-tested-ibms-8b-granite-4-1-7c393fab84f5)
- LFM2.5-8B-A1B: 64.36–64.79 on BFCL v3; Tau² Telecom 88.07 (Liquid's card) — [tinyweights](https://tinyweights.dev/posts/granite-4-1-8b-vs-lfm2-5-8b-a1b/) **[vendor]**
- LFM3-1.7B: Liquid reports BFCL V4 71.39 vs 62.83 for Qwen3.5-9B, and WebArena-Verified 38.42 vs 28.94; but RULER 128K long-context 65.56 vs 87.11 for Qwen3.5-9B. All measured by Liquid, not independent — [Liquid AI](https://www.liquid.ai/blog/lfm3) **[vendor]**
- Official Berkeley Function-Calling Leaderboard page shows "last updated December 16, 2025"; third-party mirrors disagree with each other (e.g., one lists Qwen3.5-397B-A17B top at 0.729; another lists LFM2.5-8B-A1B at 49.7%) — [BFCL official](https://gorilla.cs.berkeley.edu/leaderboard.html), [llm-stats](https://llm-stats.com/benchmarks/bfcl-v4), [BenchLM](https://benchlm.ai/benchmarks/bfcl-v4)
- A guide states Qwen occupies roughly 10 of 13 open-weight slots on BFCL and reports a steep drop from 9B to 4B on an agent score ("the practical agent floor") — [d-central](https://d-central.tech/local-llm-agent-capability/) **[page not fetched]**
- Docker's practical evaluation (30 June 2025, 21 models, 3,570 test cases, agent loop up to 5 rounds): tool-selection F1 — GPT-4 0.974, **Qwen3 14B Q4_K_M 0.971**, Qwen3 8B Q4_K_M 0.919, Claude 3 Haiku 0.933, Llama 3.1 8B Q4_K_M 0.793, Qwen2.5 7B 0.753, Gemma3 4B 0.733. Quantization showed "no significant difference" (Qwen3 8B F16 0.933 vs Q4_K_M 0.919). Average latency: Qwen3 8B ~84 s, Qwen3 14B ~142 s, vs 3.56 s for Claude 3 Haiku — [Docker blog (fetched in full)](https://www.docker.com/blog/local-llm-tool-calling-a-practical-evaluation/) **[>6 mo — 18 months old, pre-Qwen3.5/Gemma 4]**
- Gemma 4 31B scores 86.4% on τ2-bench Retail vs 6.6% for Gemma 3 27B (vendor figure relayed by a blog) — [dev.to](https://dev.to/om_shree_0709/gemma-4-didnt-just-get-smarter-it-became-a-different-kind-of-model-heres-what-the-agentic-4bni) **[vendor; 31B not a 16 GB model]**
- Multi-turn tool-loop test on RTX 5090 (April 2026): Qwen3.5-27B passed 56/78 scenario-runs (71.8%); Gemma 4 31B 100% on "React Chain" but 25% on "Multi-Source Accumulation" — [qwen36-benchmark](https://qwen36-benchmark.netlify.app/multiturn) **[larger models; >6 mo]**

**Hands-on reports on the 16 GB-class models**
- Single-author test (18 tests, RTX 5070 Ti): qwen3.5:9b produced clean structured tool calls, whereas Gemma 4 E4B underperformed due to poor shell control — [dev.to](https://dev.to/onewallai/9-reasons-qwen359b-outshines-larger-models-for-local-agents-on-rtx-5070-ti-5c69)
- Gemma 4: "E4B is much weaker at tool calling than the 26B model"; one reviewer of E4B's native function calling concluded "better than zero" is not "production-ready" — [community gist](https://gist.github.com/daniel-farina/87dc1c394b94e45bb700d27e9ea03193), [dev.to](https://dev.to/vystartasv/google-said-it-had-native-function-calling-i-tested-it-54i7)
- Community GGUF repos report 14/14 grammar-constrained tool-calling tests passing for Gemma 4 E4B and 12B at Q4_K_M — [HF AtomicChat](https://huggingface.co/AtomicChat/gemma4-e4b-it-GGUF) **[self-reported, tiny test]**
- Jan review: models under 7B "tend to produce malformed JSON tool calls" — [dev.to Jan review](https://dev.to/jovan_chan_9500711396d4e6/jan-ai-review-2026-13ei)

**Runtime bugs that look like model failures**
- Ollama + Qwen3.5-9B: tool calls printed as text instead of executed (issue #14745, workaround: pin Ollama 0.17.5); report that the registry config maps Qwen3.5 to the Qwen3 Hermes-style JSON pipeline though the model was trained on an XML-style format, plus unclosed think tags (issue #14493); thinking-end handling vs format masking (issue #14645) — [ollama#14745](https://github.com/ollama/ollama/issues/14745), [ollama#14493](https://github.com/ollama/ollama/issues/14493), [ollama#14645](https://github.com/ollama/ollama/issues/14645) **[early-2026 reports; current status not verified]**
- Users on llama.cpp "do not appear to experience the same difficulty" with Qwen3.5 tool calling — [Home Assistant forum](https://community.home-assistant.io/t/assist-qwen3-5-35b-a3b-tool-calling/991434); a guide still warns of "known broken tool-calling in Ollama" for Qwen 3.5 27B — [openclawdc](https://www.openclawdc.com/blog/best-local-llms-16gb-ram/)
- An article on Ollama v0.34.4 describes structured outputs being applied to thinking models in a single pass ("lets Qwen think before JSON, then blocks the tool call — 5 of 6 parsers tested") — [Towards AI](https://pub.towardsai.net/ollama-0-34-4-lets-qwen-think-before-json-then-blocks-the-tool-call-5-of-6-parsers-tested-8313c8dfb089) **[paywalled; details unverified]**
- Gemma 4 tool calling was broken in Ollama v0.20.0 (ollama#15241: parser failing, streaming dropping tool calls); one analysis traced a failure to an argument lost when the Jinja template was ported to Go; llama.cpp merged a fix (PR #21326); an HF write-up calls the problems layered (chat templates, stale templates embedded in GGUFs, runtime parsers across vLLM, llama.cpp, Ollama, MLX) — [dev.to](https://dev.to/vystartasv/google-said-it-had-native-function-calling-i-tested-it-54i7), [DonWeb blog](https://blog.donweb.com/ollama-function-calling-bug-gemma4-renderer/), [HF forum](https://discuss.huggingface.co/t/gemma-4-bug-fixes-and-research-request/176979)

**Structured output mechanisms**
- llama.cpp converts JSON Schema to a GBNF grammar when passed in `response_format` on `/chat/completions` (or `json_schema` on `/completion`); invalid tokens get zero probability; the schema constrains output but is not injected into the prompt — [llama.cpp grammars README](https://raw.githubusercontent.com/ggml-org/llama.cpp/HEAD/grammars/README.md), [Liquid docs](https://docs.liquid.ai/deployment/on-device/llama-cpp/structured-output)
- llama.cpp function calling works for "~any model" when the server is started with `--jinja`; parallel tool calls are disabled by default and enabled per request with `parallel_tool_calls: true` — [llama.cpp function-calling doc (mirror)](https://sources.debian.org/src/llama.cpp/8064%2Bdfsg-2/docs/function-calling.md)
- Ollama has supported constraining output to a JSON schema since December 2024 — [Ollama blog](https://registry.ollama.ai/blog)
- Guardrails playbook title claim: taking an 8B local model "from 53% to 99%" on tool-call validity with validation/repair guardrails — [dev.to](https://dev.to/monuminu/llm-agent-guardrails-the-engineering-playbook-for-taking-an-8b-local-model-from-53-to-99-on-18c) **[single author]**

### Inferences
- For a triage/classification/extraction agent, the reliable pattern is **JSON-schema-constrained output (grammar) + one tool per turn + deterministic orchestration in code**, not free-form multi-tool autonomy. AgentFloor's result (≥80% on single-tool, <80% on two-tool chains, <60% beyond) is the best quantitative basis for this.
- Qwen3.5-9B is the safest tool-calling pick in the 16 GB class, but should be served through **llama.cpp/llama-server (or a recent, verified Ollama)** and tested with the exact GGUF/template in use; Gemma 4 12B is plausible but less documented for tools; E4B/4B-class models should be limited to classification/routing with constrained output.
- Vendor BFCL numbers (LFM3 71.39 vs Qwen3.5-9B 62.83) suggest tiny specialised models can beat larger general ones on function-call formatting, but they trade away long-context ability (RULER) and are not independently verified.
- Hallucination remains high for small models (80–82% on AA-Omniscience for Qwen3.5 4B/9B, see §1), so answers must be grounded in retrieved text or tool results rather than model memory.

### Gaps
- No independent BFCL V4 or τ²-bench numbers were found for Qwen3.5-9B, Gemma 4 12B or Ministral 3 14B from the official leaderboards (official BFCL page appears stale since Dec 2025; dynamic tables not retrievable).
- No controlled head-to-head tool-calling test of the exact 16 GB shortlist (Qwen3.5-9B vs Gemma 4 12B vs Ministral 3 14B vs Granite 4.1 8B) was found.
- Whether the Ollama Qwen3.5/Gemma 4 tool-calling issues are fixed in the December 2026 release line was not confirmed.
- No tool-calling evaluation in Portuguese was found (all benchmarks are English).

---

## 3. How good are small local models at European Portuguese (pt-PT)? Are Portuguese-specific models usable locally?

### Takeaway
Most LLMs drift to Brazilian Portuguese unless explicitly steered, and the steering is less reliable for pt-PT than pt-BR; the national **AMALIA-9B** model (Apache 2.0, ~9B, 32K context, community GGUFs at ~5.2–5.6 GB Q4_K_M) is the only model tuned for pt-PT and is runnable on a 16 GB machine via llama.cpp/Ollama, but it is an EuroLLM adaptation with no evidence of tool-calling strength — best used as a pt-PT drafting/rewriting model alongside a general agent model.

### Cited Findings
- AMALIA was officially presented on 1 July 2026 as the first open LLM developed for European Portuguese — [Portuguese Government](https://portugal.gov.pt/pt/gc25/comunicacao/comunicados/portugal-apresenta-o-amalia-o-primeiro-modelo-de-linguagem-aberto-desenvolvido-em-portugues-europeu), [NOVA FCT](https://www.fct.unl.pt/en/news/2026/07/amalia-llm-project-led-nova-fct-now-available)
- Apache 2.0, on Hugging Face under the `amalia-llm` organisation; ~9B parameters; extends EuroLLM's pretraining; context raised to 32,000 tokens; ~€7M PRR funding through 2027; coordinated by NOVA FCT — [TNW](https://thenextweb.com/news/portugal-open-source-ai-model-amalia), [ActuIA](https://www.actuia.com/es/news/mientras-francia-debate-la-soberania-en-ia-portugal-ya-ha-entregado-la-suya-por-7-meur/)
- Official checkpoints include AMALIA-9B-0626-SFT, AMALIA-9B-0626-DPO and earlier 1225 variants — [HF amalia-llm](https://huggingface.co/amalia-llm/AMALIA-9B-0626-SFT)
- No official GGUF found; community conversions exist: layerx-labs DPO Q4_K_S ~5.4 GB, Q4_K_M ~5.6 GB, Q8_0 ~9.7 GB; teex-pt DPO Q4_K_M 5.2 GB, Q8_0 9.1 GB with `ollama run hf.co/teex-pt/AMALIA-9B-0626-DPO-GGUF:Q4_K_M`; measured perplexity change ≈ −0.1% at Q8_0 and +2.7% at Q4_K_M vs BF16; card recommends prompting in European Portuguese; MLX 4-bit/8-bit builds also exist — [HF layerx-labs](https://huggingface.co/layerx-labs/AMALIA-9B-0626-DPO-GGUF), [HF teex-pt](https://huggingface.co/teex-pt/AMALIA-9B-0626-DPO-GGUF), [HF KikoCis](https://huggingface.co/KikoCis/AMALIA-9B-0626-SFT-GGUF)
- AMALIA technical report (arXiv 2603.26511, March 2026): matches strong baselines on translated benchmarks while substantially improving pt-PT-specific evaluations; `.br` domains filtered from training data — [arXiv](https://arxiv.org/abs/2603.26511); secondary summary: strongest among fully open models, outperforming the larger Gemma 3-12B on culture-bound semantics and lexicology — [HF paper page](https://huggingface.co/papers/2603.26511) **[self-reported]**
- A December 2025 report said AMALIA had the best score among fully open-source models on Portuguese national-exam essay questions — [Renascença](https://rr.pt/noticia/pais/2025/12/29/ia-amalia-com-melhor-desempenho-em-portugues-europeu-face-a-outros-modelos-abertos/453348/)
- AMALIA is a base LLM, not a chatbot product; critical commentary notes it remains an adaptation of an existing base model, far from leading US/Chinese systems — [ECO](https://eco.sapo.pt/descodificador/a-inteligencia-artificial-ja-fala-portugues-o-que-e-o-amalia-e-em-que-setores-vai-ser-aplicado/), [ActuIA](https://www.actuia.com/es/news/mientras-francia-debate-la-soberania-en-ia-portugal-ya-ha-entregado-la-suya-por-7-meur/)
- Portugal Global states the final, multimodal version was made available on 1 July 2026 as open source; a speech variant "AMALIA-SFT-FALA" (ONNX) exists on HF — [Portugal Global](https://portugalglobal.pt/en/trade/international-promotion/portugal-is-the-official-partner-country-of-the-smart-country-convention-2026/amalia-artificial-intelligence-multimodal-language-agent/), [HF OpenVoiceOS](https://huggingface.co/OpenVoiceOS/amalia-sft-fala-onnx)
- **P3B3** (NOVA, MeLLM 2026, arXiv 2606.16753): 74 multi-turn dialogues measuring pt-PT vs pt-BR variety bias. Most LLMs show a strong bias toward pt-BR; controllability varies; larger/newer models are more controllable; the pt-PT prompt is less reliably followed than the pt-BR prompt; LLaMA-based models show the weakest pt-PT alignment and drift toward Brazilian Portuguese over multiple turns — [arXiv](https://arxiv.org/abs/2606.16753)
- P3B3 leaderboard figures (0–100, higher = more European): AMALIA-9B 91.2 with **no** variety prompt; Gemma-4-31B 98.0 when explicitly prompted for pt-PT; Gemini-3-Flash 99.8 — [benchmarklist](https://benchmarklist.com/benchmarks/p3b3/) **[third-party aggregator]**
- ALBA (PROPOR 2026, arXiv 2603.26516): expert-built pt-PT benchmark across eight linguistic dimensions (language variety, culture-bound semantics, discourse, word plays, syntax, morphology, lexicology, phonetics) with LLM-as-judge — [arXiv](https://arxiv.org/pdf/2603.26516)
- Earlier pt-PT models: GlórIA (2024), a decoder trained on ~35 billion pt-PT tokens; Gervásio, Llama-based fine-tunes for pt-PT (Univ. Lisboa) — [PROPOR 2024 paper](https://aclanthology.org/2024.propor-1.45.pdf), [arXiv AMALIA report](https://arxiv.org/html/2603.26511v1) **[>6 mo; pre-2025 generation]**
- Gemma 4: "out-of-the-box support for 35+ languages, pre-trained on 140+" — no per-language (Portuguese) breakdown in the card — [Google model card](https://ai.google.dev/gemma/docs/core/model_card_4)

### Inferences
- Practical recipe for pt-PT on small models: (1) system prompt written **in** European Portuguese with explicit variety instruction and a few pt-PT examples (tu/você conventions, "equipa/ecrã/telemóvel/fatura", no gerund-heavy constructions); (2) keep customer-facing drafts short and human-reviewed; (3) optionally route final wording through AMALIA-9B, which defaults to pt-PT without steering (91.2 unprompted).
- Gemma-family models look like the best *general* small models for pt-PT steering (Gemma-4-31B at 98.0 when prompted; AMALIA's own baseline of comparison was Gemma 3-12B), which favours **Gemma 4 12B** over Qwen for Portuguese text quality on 16 GB — but this is extrapolated from the 31B result, not measured on 12B.
- Llama-derived models (and therefore Gervásio-style Llama fine-tunes of older generations) are the weakest starting point for pt-PT; GlórIA/Gervásio are superseded by AMALIA for practical use.
- Running AMALIA-9B (5.2–5.6 GB) *and* a 9–12B agent model simultaneously will not fit in 8–11 GB; they must be swapped (load on demand) or the agent model must be a 4B-class model.
- Classification/routing of Portuguese emails is language-robust (labels are constrained); the variety problem mainly affects *generated* customer-facing text.

### Gaps
- P3B3 scores for Qwen3.5-9B, Gemma 4 12B/E4B and other small models were not retrievable (paper tables not accessible); whether small Qwen models can be steered to pt-PT reliably is unknown.
- No evidence found on AMALIA's function-calling/JSON abilities or on its chat-template support in Ollama/llama.cpp; no independent hands-on reviews of AMALIA GGUFs found.
- Could not confirm from the model card what "multimodal" covers in the July 2026 AMALIA release or its memory needs.
- No pt-PT-specific benchmark of local embedding or speech models was found (see §6).

---

## 4. Realistic tokens/second (CPU-only vs mid-range GPU) and what it means for agent workloads

### Takeaway
On CPU-only dual-channel desktops expect roughly **8–13 tokens/s for 7–9B Q4 models (DDR4 low end, DDR5 high end), 2–9 t/s for 12–14B, and ~12–15 t/s for 2–4B**; memory bandwidth, not core count, is the limiter. A 12 GB RTX 3060 runs Qwen3.5-9B at ~37–55 t/s and an 8 GB card at ~12–23 t/s. CPU-only is adequate for batch triage of 50–200 emails/day but too slow for interactive multi-step tool loops; any 8–12 GB GPU changes that.

### Cited Findings

**CPU-only**
- Dual-channel DDR4-3200 (~51 GB/s) gives roughly 8–10 tok/s for 7B-class Q4 models; DDR5-4800 (~77 GB/s) roughly 11–13 tok/s; channel count matters more than memory speed; "memory bandwidth determines your tokens per second, not your core count or clock speed" — [InsiderLLM CPU-only guide](https://insiderllm.com/guides/cpu-only-llms-what-actually-works/)
- Llama 3.1 8B Q4_K_M: ~8.8 tok/s on Ryzen 7 5800X with DDR4-3600, ~13.2 tok/s on Ryzen 9 9950X3D-class with DDR5-6000; 13B: 4–6 tok/s on the 5800X — [SpecPicks 5800X](https://specpicks.com/reviews/ryzen-7-5800x-cpu-llm-inference-vs-12gb-gpu-2026), [SpecPicks 3D V-Cache](https://specpicks.com/reviews/ryzen-3d-vcache-cpu-only-llm-inference-2026)
- 14B (Phi-4) at Q4_K_M: ~2–5 tok/s on dual-channel DDR4-3200, ~5–9 tok/s on dual-channel DDR5-5600 (Sept 2026 guide) — [bestllmfor](https://bestllmfor.com/guides/phi-4-14b-cpu-only-inference-speed/) **[estimate]**
- Small models (2B–4B): 12–15 tok/s on desktop CPUs (general guide) — [Techplained](https://www.techplained.com/run-llms-without-gpu) **[estimate]**
- Outlier: a guide shows Qwen3-8B Q4_K_M on a 16-thread Ryzen 9 at 210 tok/s prompt processing and 26.4 tok/s generation, vs ~80 tok/s on an RTX 3070 — its tables are labelled "expected output" — [markaicode](https://markaicode.com/benchmarks/llamacpp-tokens-per-second-benchmark/) **[unverified]**
- Q8 reads about twice the bytes per token of Q4, so decode roughly halves — [dev.to](https://dev.to/ikkun1222/cpu-only-llm-inference-16-threads-46gb-1j7a)
- Gemma 4 12B CPU-only: one guide estimates only 1–3 tokens/s on a modern desktop CPU — [Gemma 4 16 GB guide](https://manishklach.github.io/writings/gemma-4-16gb-local-ai-guide.html) **[estimate; the search summary did not say which of several Gemma 4 12B guides gave this figure, so the URL attribution is uncertain; conflicts with the bandwidth-based figures above]**
- Sparse MoE on CPU: Qwen4-35B-A3B (low-bit UD-IQ2_XXS, mmap, 65K context) on a Xeon with **16 GB RAM**: 5.5 tok/s on a short prompt; over an 11-request agent session, 12,281 prompt tokens at 47.5 tok/s and 3,749 generated tokens at 8.3 tok/s — [HackerNoon](https://hackernoon.com/i-ran-qwen4-on-a-cpu-with-16gb-ram-and-put-it-up-against-gemini-flash)
- Qwen 4 35B on an 8 GB CPU-only PC with the smallest quant: 5.75 tok/s decode; `--no-repack` avoids llama.cpp copying repacked weights into non-evictable RAM — [InsiderLLM](https://insiderllm.com/guides/qwen-4-35b-4gb-gpu-cpu-only/)
- Qwen3.5-35B-A3B UD-Q4_K_XL (19.17 GB) CPU-only: 5.56 tok/s at 8 threads — [igllama showcase](https://bkataru.github.io/igllama/showcase/qwen35-35b/); Gemma 4 26B CPU inference ≈ 5 tok/s (article title) — [dev.to](https://dev.to/kunal_d6a8fea2309e1571ee7/gemma-4-26b-cpu-inference-benchmark-5-toks-production-math-2026-22ai)

**Integrated graphics**
- Blog estimates: CPU-only on an eight-core laptop with a 7B quantized model lands at 3–7 tok/s; Vulkan offload on Iris Xe / Radeon 780M "typically" reaches 8–15 tok/s — [zenvanriel](https://zenvanriel.com/ai-engineer-blog/local-ai-integrated-graphics-vulkan-offload/) **[unbenchmarked estimate]**
- On unified-memory AMD iGPUs, Vulkan beats ROCm by +2–25% in llama.cpp tests — [llama.cpp discussion](https://github.com/ggml-org/llama.cpp/discussions/21043)

**Discrete GPUs (6 / 8 / 12 GB)**
- RTX 3060 12 GB, Qwen3.5-9B Q4_K_M: ~36.8 tok/s using 6.6 GB of 12 GB (llmrun); ~38 (modelfit); ~40–43 (willitrunai); ~55 up to 8K context (llmconfigurator) — [llmrun](https://llmrun.dev/gpu/rtx-3060-12gb?featured=0), [modelfit](https://modelfit.io/gpu/rtx-3060/), [willitrunai](https://willitrunai.com/can-run/hf-unsloth--qwen3-5-9b-gguf-on-rtx-3060-12gb), [llmconfigurator](https://llmconfigurator.com/en/can-i-run/qwen3-5-on-rtx-3060) **[mostly modelled estimates]**
- RTX 3060 12 GB, Gemma 4 12B Q4_K_M: 9.0 GB, ~28.4 tok/s — [llmrun](https://llmrun.dev/gpu/rtx-3060-12gb?featured=0) **[estimate]**
- RTX 3070: ~80 tok/s for an 8B at Q4_K_M, about 3× a 16-core CPU — [markaicode](https://markaicode.com/benchmarks/llamacpp-tokens-per-second-benchmark/)
- 8 GB cards, Qwen3.5-9B Q4_K_M: needs ~8.2 GB with context so runs with partial offload on an RTX 4060 8 GB; reported/estimated 12.4, 19.2 and 23.4 tok/s; RTX 3050 8 GB ~13.3 tok/s with ~6K safe context — [InsiderLLM setup guide](https://insiderllm.com/guides/qwen-3-5-9b-setup-guide/), [willitrunai](https://willitrunai.com/can-run/hf-lmstudio-community--qwen3-5-9b-gguf-on-rtx-4060-8gb), [llmrun](https://llmrun.dev/model/qwen-qwen3-5-9b?hw=g.rtx-4060)
- Qwen3.5-4B: ~48 tok/s on RTX 3050 8 GB with up to ~28K context; on a 6 GB RTX 3060 (laptop) community figures are 25–40 tok/s for 4B vs 15–22 tok/s for 9B — [willitrunai](https://willitrunai.com/zh/can-run/qwen-3.5-4b-on-rtx-3050-8gb), [craftrigs](https://craftrigs.pages.dev/guides/8gb-vram-guide-qwen-3-5-9b-setup-benchmarks/)
- MoE with partial CPU offload on RTX 3060 12 GB: Gemma 4 26B-A4B 22–32 tok/s and Qwen3.6-35B-A3B 18–26 tok/s at short contexts (neither fits fully at Q4_K_M; ~10.5–10.8 GB resident VRAM) — [SpecPicks](https://specpicks.com/reviews/qwen36-35b-a3b-vs-gemma4-26b-rtx-3060-12gb-2026) **[other pages on the same site give 12–18 tok/s]**
- Qwen4-35B-A3B: headline 77 tok/s on an RTX 3060; ~40 tok/s on an 8 GB RTX 2070 Super **with 32 GB system RAM** — [Wccftech](https://wccftech.com/alibabas-free-qwen4-ai-now-runs-at-a-blistering-710-tokens-per-second-on-an-rtx-5090-while-even-the-rtx-3060-manages-77/), [pasqualepillitteri](https://pasqualepillitteri.it/en/news/39173/qwen4-35b-a3b-local-speed-vram-pc-mac)

**Apple Silicon reference**
- 24 GB M4 Mac mini: Ollama default `qwen3.5:9b` 27.3 tok/s (uses the model's multi-token-prediction head); GGUF Q4_K_M via llama.cpp runner 17.1; mlx-lm 21.3; LM Studio 20.1 — [computingforgeeks](https://computingforgeeks.com/ollama-lm-studio-mlx-mac/)
- 16 GB M4 (community entry): Qwen3.5-9B ~10.1 tok/s generation, 213 tok/s prompt, at 1K context — [oMLX community benchmarks](https://omlx.ai/benchmarks/39bp0btg) **[single community run; exact entry not verified]**

**End-to-end latency**
- Docker's agent-loop tests measured ~84 s average per test for Qwen3 8B and ~142 s for Qwen3 14B locally vs 3.56 s for Claude 3 Haiku — [Docker](https://www.docker.com/blog/local-llm-tool-calling-a-practical-evaluation/) **[>6 mo]**

### Inferences
- **Speed table to plan with (4-bit, short context; ranges are from the sources above):**

  | Model class | CPU DDR4 dual-ch | CPU DDR5 dual-ch | iGPU (Vulkan) | 6–8 GB GPU | 12 GB GPU |
  |---|---|---|---|---|---|
  | 2–4B | ~10–15 t/s | ~12–20 t/s (extrapolated) | not sourced | 25–48 t/s | faster (not sourced) |
  | 7–9B | 8–10 t/s | 11–13 t/s | 8–15 t/s (est.) | 12–23 t/s (tight fit / partial offload) | 37–55 t/s |
  | 12–14B | 2–5 t/s | 5–9 t/s | not sourced | partial offload only (not sourced) | ~28 t/s (Gemma 4 12B) |
  | 26–35B MoE (A3B/A4B) | ~5–8 t/s only with low-bit quant + mmap on 16 GB | same | — | ~40 t/s reported with 32 GB RAM | 18–32 t/s (needs >16 GB RAM for Q4) |

- **Workload arithmetic (assumption: 2,000 input + 400 output tokens per email/ticket for classify + extract + draft):** 200 items/day = 400k prompt tokens + 80k generated tokens. CPU-only at ~10 t/s generation and ~50–200 t/s prompt processing → 80k/10 = 2.2 h generation + 0.6–2.2 h prompt evaluation ≈ **3–4.5 h of compute per day** (≈1 h for 50 items). Feasible as a queue running in the background (~1 min per item), not as a real-time responder. On a 12 GB GPU at ~40 t/s generation the same load is ≈ 35–45 minutes/day and a single item takes ~10–15 s.
- Pure classification/routing (≤20 output tokens with a JSON schema) is dominated by prompt processing, so a 4B model on CPU can do it in a few seconds per email; this is the best-fitting local task.
- Multi-step tool loops multiply latency: each step re-sends the growing context. A 10-step loop with 4–8K context at CPU speeds is several minutes (consistent with Docker's 84–142 s per ≤5-round test even on a fast Mac); prompt caching/KV reuse in llama-server helps only when the prefix is unchanged.
- With **16 GB system RAM**, the MoE "big model" route is constrained even with a GPU: Q4 files of 17–31 GB exceed RAM, so only low-bit quants with mmap are possible; the reported 40–77 t/s MoE numbers assume ≥32 GB RAM.
- Thinking/reasoning mode multiplies output tokens (Nanbeige 121k tokens per benchmark task; Qwen4 "175M output tokens" in AA tests), so on CPU thinking should be disabled or capped for routine tasks.

### Gaps
- No clean, controlled 2026 llama-bench table for Qwen3.5-9B / Gemma 4 12B on a typical 6–8-core DDR4/DDR5 desktop CPU was found; CPU figures are mostly for older 7–8B models or estimates.
- Prompt-processing (prefill) speed on CPU for 9–12B models is poorly documented (one unverified 210 t/s figure; 47.5 t/s for a 35B-A3B on a Xeon).
- No measured numbers for Gemma 4 E4B on 6 GB cards, nor for 12–14B partial offload on 6–8 GB cards.
- Most GPU numbers come from calculator sites (llmrun, willitrunai, llmconfigurator) rather than measured runs.

---

## 5. Runtimes: Ollama, llama.cpp, LM Studio, Jan — APIs, structured output, tool calling, memory settings, Windows vs Linux

### Takeaway
All four mainstream runtimes expose an OpenAI-compatible API; **Ollama, llama.cpp's llama-server and LM Studio also expose an Anthropic-compatible `/v1/messages` endpoint** (all added in early 2026). For an always-on agent on 16 GB, llama-server (best template/tool-calling fidelity, grammar-constrained JSON, router mode) or Ollama (easiest lifecycle management) are the practical choices; the critical settings are an explicit context length, KV-cache quantization, keep-alive and a one-model-at-a-time limit.

### Cited Findings

**Ollama**
- Anthropic Messages API compatibility announced 16 January 2026 — [Ollama blog](https://ollama.com/blog/claude); supports a subset: messages, streaming, function calling; a third-party guide for 0.17 lists streaming, multi-turn, system prompts, tool calling, vision (base64 only) and extended-thinking parameters — [Ollama docs](https://docs.ollama.com/api/anthropic-compatibility), [InsiderLLM](https://insiderllm.com/guides/ollama-0-17-new-features/)
- Structured outputs constrained by JSON schema since 6 December 2024 — [Ollama blog](https://registry.ollama.ai/blog)
- Default context length is chosen by VRAM: <24 GiB → 4k, 24–48 GiB → 32k, ≥48 GiB → 256k; docs recommend **at least 64,000 tokens** for web search, agents and coding tools; FAQ default 4096, overridable with `OLLAMA_CONTEXT_LENGTH` or per-request `num_ctx` — [Ollama context-length docs](https://docs.ollama.com/context-length), [Ollama FAQ](https://docs.ollama.com/faq.md)
- `OLLAMA_KV_CACHE_TYPE`: default f16; q8_0 ≈ half the cache memory with little precision loss, q4_0 ≈ a quarter with more loss; only applies when flash attention is enabled (`OLLAMA_FLASH_ATTENTION=1`); global for all models. `OLLAMA_KEEP_ALIVE` default 5m (negative = keep loaded indefinitely; per-request `keep_alive` overrides). `OLLAMA_MAX_LOADED_MODELS` default reported as 0/auto — [dev.to env-var guide](https://dev.to/threesevenths/ollama-environment-variables-362j), [Ollama FAQ](https://docs.ollama.com/faq.md) **[defaults from third-party pages; verify]**
- 2026 additions: `ollama launch` (sets up Claude Code, OpenCode, Codex against local models), MLX backend on Apple Silicon, web search/subagents — [Ollama blog](https://registry.ollama.ai/blog), [besthub](https://www.besthub.dev/articles/new-ollama-features-instant-model-switching-subagents-and-built-in-web-search-f1f07091cbde)
- Latest stable reported as 0.40.21 on 4 December 2026 — [Wikipedia](https://en.wikipedia.org/wiki/Ollama) **[unconfirmed; other sources show inconsistent version sequences]**
- Any HF GGUF can be pulled with `ollama run hf.co/<repo>:<quant>` — [HF teex-pt card](https://huggingface.co/teex-pt/AMALIA-9B-0626-DPO-GGUF)
- Known 2026 tool-calling/template bugs with Qwen3.5 and Gemma 4 (see §2) — [ollama#14493](https://github.com/ollama/ollama/issues/14493)

**llama.cpp (llama-server)**
- Anthropic Messages API added in PR #17570 (HF announcement 19 January 2026): `POST /v1/messages` with streaming and `POST /v1/messages/count_tokens`; requests are translated to the internal OpenAI-compatible pipeline; **tool use requires `--jinja`** — [HF blog](https://huggingface.co/blog/ggml-org/anthropic-messages-api-in-llamacpp), [PR #17570](https://github.com/ggml-org/llama.cpp/pull/17570)
- Router mode: start the server without a model to host several models, each in its own child process; `--models-max N` caps simultaneously loaded models; `--models-preset` INI file; logs still mark it "experimental" — [glukhov.org](https://glukhov.org/llm-hosting/llama-cpp/llama-server-router-mode/), [DeepWiki](https://deepwiki.com/ggml-org/llama.cpp/6.3-router-mode-and-model-management)
- JSON-schema → GBNF grammar constrained output via `response_format`; function calling for ~any model with `--jinja`; parallel tool calls opt-in — [grammars README](https://raw.githubusercontent.com/ggml-org/llama.cpp/HEAD/grammars/README.md), [function-calling doc](https://sources.debian.org/src/llama.cpp/8064%2Bdfsg-2/docs/function-calling.md)
- Memory-relevant behaviour: mmap loading lets weights be paged from disk; `--no-repack` prevents extra RAM copies of repacked Q4 weights on small-RAM boxes; `--n-cpu-moe` keeps MoE expert layers on CPU while the rest sits in VRAM — [InsiderLLM](https://insiderllm.com/guides/qwen-4-35b-4gb-gpu-cpu-only/), [Lemmy thread](https://lemmy.world/post/50066075)
- llama.cpp received day-one support for Qwen4-35B-A3B and upstream support for Inkling 2 Mini — [toolhalla weekly](https://toolhalla.ai/blog/this-week-in-local-ai-2026-12-04)

**LM Studio**
- `llmster` is the headless daemon (no GUI), started with `lms daemon up`; server on localhost:1234 — [LM Studio docs](https://lmstudio.ai/docs/app/basics/lmstudio-vs-llmster-vs-lms), [headless docs](https://lmstudio.ai/docs/developer/core/headless)
- Anthropic-compatible `/v1/messages` added in LM Studio 0.4.1; requires a non-empty `x-api-key` header (value not validated); also offers `/v1/chat/completions`, `/v1/responses` (with remote MCP) and a native `/api/v1/chat` — [LM Studio Anthropic compat](https://lmstudio.ai/docs/developer/anthropic-compat), [LM Studio REST docs](https://lmstudio.ai/docs/developer/rest/endpoints)

**Jan**
- Built-in OpenAI-compatible server powered by llama.cpp (desktop default port 1337); chat completions support tool calls and streaming; CLI `jan serve` runs headless on localhost:6767/v1 and auto-detects llama.cpp or MLX; MCP servers connectable since v0.7.9 with per-tool enablement — [Jan docs](https://jan.ai/docs/desktop/api-server), [Jan CLI docs](https://www.jan.ai/docs/desktop/cli), [dev.to review](https://dev.to/jovan_chan_9500711396d4e6/jan-ai-review-2026-13ei)

**Windows vs Linux / WSL2**
- Native Windows vs WSL2: ~10–13% tok/s difference in one test, near zero with full NVIDIA GPU offload; the choice "does not come down to generation speed" on NVIDIA — [Windows Central](https://www.windowscentral.com/artificial-intelligence/ollama-on-wsl-works-just-as-well-as-natively-on-windows-11), [PromptQuorum](https://www.promptquorum.com/prompt-bites/wsl2-vs-native-windows-ollama)
- WSL2 pitfalls: do not install a Linux NVIDIA driver inside the distro (breaks the GPU stub); keep model files on the Linux filesystem (NTFS↔ext4 crossing is slow); AMD GPUs are better served by native Windows Ollama; do not run Windows and WSL Ollama at the same time — [InsiderLLM WSL2 guide](https://insiderllm.com/guides/wsl2-local-ai-windows-guide/), [PromptQuorum](https://www.promptquorum.com/prompt-bites/wsl2-vs-native-windows-ollama)
- July 2026 comparison argues native Linux wins on raw speed and calls WSL2 overhead a measurable tax — [dev.to](https://dev.to/kunal_d6a8fea2309e1571ee7/linux-vs-windows-vs-macos-for-local-ai-2026-compared-4915)
- A blog claims Microsoft previewed "WSL 3" at Build 2026 with GPU access within 3–5% of bare metal — [dev.to](https://dev.to/jovan_chan_9500711396d4e6/wsl-3-gpu-passthrough-for-local-ai-on-windows-in-2026-near-native-ollama-llamacpp-and-pytorch-59eg) **[single source, unverified]**

**Context pitfalls reported by practitioners**
- Local servers silently fall back to small default contexts, a recurring cause of broken agent loops; oversized default context is "one of the easiest ways" to cause swap thrash/OOM on 16 GB — [dev.to coding agents](https://dev.to/dublecc/running-ai-coding-agents-locally-in-2026-what-actually-works-4ogl), [Gemma 4 16 GB guide](https://manishklach.github.io/writings/gemma-4-16gb-local-ai-guide.html) **[second quote: URL attribution uncertain — one of several Gemma 4 12B guides in the search results]**

### Inferences
- Because Ollama defaults to **4k context on this hardware** (<24 GiB VRAM) while its own docs want ≥64k for agents, and a 64k context will not fit beside a 9–12B model in 8–11 GB, the realistic configuration is an explicit 8k–16k context with q8_0 KV cache, and agent prompts/tool lists designed to fit that budget.
- Suggested 16 GB settings (derived from the cited behaviours): one resident model (`OLLAMA_MAX_LOADED_MODELS=1` or `--models-max 1`), `OLLAMA_NUM_PARALLEL=1`, flash attention on + `OLLAMA_KV_CACHE_TYPE=q8_0` (llama.cpp: `--cache-type-k q8_0 --cache-type-v q8_0`), explicit context (`OLLAMA_CONTEXT_LENGTH=8192..16384` / `-c`), `keep_alive=-1` for the main agent model to avoid reload latency, mmap left on, embeddings served by a tiny separate model.
- An Anthropic-compatible endpoint on all three major runtimes means agent frameworks written for the Anthropic Messages API (or OpenAI Chat Completions) can be pointed at a local model by changing base URL and model name; feature parity (prompt caching, batches, strict structured outputs) should not be assumed.
- For 24/7 operation, a Linux install with systemd (or Windows-native Ollama as a background app with sleep disabled) is simpler than WSL2, which adds VM memory overhead on a machine where RAM is the binding constraint. On 16 GB, WSL2's default memory cap (a fraction of host RAM) can further limit the model — verify `.wslconfig`.

### Gaps
- Could not read the Ollama or LM Studio Anthropic-compat feature tables (unsupported features, structured-output support on `/v1/messages`).
- No authoritative source found on Windows sleep/power settings, running Ollama/llama-server as a Windows service, or long-uptime stability; no source on WSL2 memory-cap defaults.
- Ollama's exact current version and whether its 2026 "new engine" fixed the Qwen3.5/Gemma 4 template issues not confirmed.
- llama.cpp flags `--cache-type-k/v` and their memory savings were not confirmed by a search result (known flags, but uncited here).
- LM Studio licence terms for commercial use were not checked.

---

## 6. Small embedding models, rerankers, vision and speech that fit alongside

### Takeaway
A 300–600M embedding model (EmbeddingGemma ~308M, bge-m3 ~568M, Qwen3-Embedding-0.6B) plus an optional 0.6B reranker (bge-reranker-v2-m3 or Qwen3-Reranker-0.6B) is enough for help-centre RAG and costs well under 1–2 GB; vision now comes "free" with the main model (Qwen3.5 and Gemma 4 are natively multimodal), and Whisper large-v3-turbo / Voxtral Mini / Parakeet v3 cover Portuguese speech with ~4–5% WER.

### Cited Findings
- EmbeddingGemma: 308M parameters, built on Gemma 3; state of the art on MTEB (Multilingual, v2) for models under 500M parameters, ranked 8th overall — [arXiv 2509.20354](https://arxiv.org/pdf/2509.20354) **[>6 mo]**
- EmbeddingGemma 2 (arXiv 2610.37364, Oct 2026): "unified and efficient multimodal representations"; improves over its predecessor on multilingual text; only two smaller models surpass it on multilingual text — [arXiv 2610.37364](https://arxiv.org/pdf/2610.37364)
- On MTEB(por) (Brazilian Portuguese), a community table lists bge-m3 (568M) at 0.6157 and multilingual-e5-large-instruct at 0.6409; a compact pt-BR model derived from embeddinggemma-300m claims to match or beat larger multilingual embedders — [HF colibri-embed-ptbr](https://huggingface.co/tardellirs/colibri-embed-ptbr) **[self-reported; pt-BR]**
- MTEB-PT paper (2026): a model's rank on the global multilingual leaderboard predicts its Portuguese rank only moderately — [HF paper page](https://huggingface.co/papers/2607.04581.md)
- Qwen3-Embedding-0.6B: ~0.58–0.61 on a BEIR-style average, "competitive retrieval at small size" — [arXiv 2607.23507](https://arxiv.org/pdf/2607.23507)
- Rerankers: bge-reranker-v2-m3 and Qwen3-Reranker-0.6B are both ~0.6B with similar online compute cost (24.2× vs 28.2× in one paper's units) — [Lychee-Reranker paper](https://arxiv.org/pdf/2606.22807); Qwen3-Reranker-0.6B listed as Apache 2.0 — [Mixpeek](https://www.mixpeek.com/model/Qwen/Qwen3-Reranker-0.6B)
- Measured average latency 241 ms for bge-reranker-v2-m3 (hardware unspecified) — [MemReranker paper](https://arxiv.org/pdf/2605.06132)
- jina-reranker-v3 (0.6B, listwise): 61.94 nDCG@10 on BEIR; jina-reranker-v3.5 reports 63.20 BEIR / 74.11 MIRACL vs 56.94 / 67.12 for Qwen3-Reranker-0.6B, but is licensed **CC BY-NC 4.0** (non-commercial) — [Jina](https://jina.ai/news/jina-reranker-v3-0-6b-listwise-reranker-for-sota-multilingual-retrieval/), [HF jina-reranker-v3.5](https://huggingface.co/jinaai/jina-reranker-v3.5) **[vendor]**
- Speech-to-text, Portuguese ranking (dataset/variety not specified): Voxtral-Mini-3B-2507 3.84, Voxtral-Mini-4B-Realtime-2602 3.87, whisper-large-v3-turbo 4.17, parakeet-tdt-0.6b-v3 4.96 (WER-type scores) — [handy.computer](https://models.handy.computer/languages/pt)
- Parakeet TDT 0.6B v3: 6.32 average WER with RTFx ≈ 3,333 on the Open ASR Leaderboard (GPU); a Portuguese-language review says Parakeet is much faster than Whisper on an ordinary CPU; Whisper small and turbo are the CPU-suitable variants — [HF Open ASR blog](https://huggingface.co/blog/open-asr-leaderboard), [OpenWhispr](https://openwhispr.com/pt/blog/parakeet-vs-whisper-vs-nemotron)
- Vision: all Qwen3.5 small models include native vision; Gemma 4 12B accepts vision and audio natively (encoder-free); Ministral 3 includes image understanding — [Artificial Analysis](https://artificialanalysis.ai/articles/qwen3-5-small-models), [Google developers blog](https://developers.googleblog.com/gemma-4-12b-the-developer-guide/), [Mistral docs](https://docs.mistral.ai/models/ministral-3-14b)
- LFM3-VL-2B / LFM3-Audio-2B (18 languages, tool calling) / LFM3-Omni-2B are ~2B multimodal options — [Liquid AI](https://www.liquid.ai/blog/lfm3)
- Image/audio inputs add memory overhead on top of the Gemma 4 12B file size — [atomic.chat](https://atomic.chat/blog/guides/best-local-llm-16gb)

### Inferences
- Default RAG stack for a pt-PT + English help centre on 16 GB: EmbeddingGemma (≈0.3–0.6 GB RAM in 4/8-bit) or bge-m3 (≈1.2–2.3 GB at FP16/FP32) for retrieval; add bge-reranker-v2-m3 or Qwen3-Reranker-0.6B only if top-k precision is poor, and run it on demand (reranking 20–30 chunks on CPU will take seconds). Avoid jina-reranker-v3.5 for commercial use (non-commercial licence).
- Because Portuguese rank is only moderately predicted by global MTEB rank, a small in-house test set (30–50 real help-centre questions) is worth more than leaderboard position; all cited Portuguese numbers are pt-BR.
- A separate vision model is unnecessary: screenshot/invoice reading can use the main Qwen3.5-9B or Gemma 4 12B (with mmproj/vision overhead budgeted).
- Speech: whisper-large-v3-turbo (≈0.8B) is the safe default for pt-PT voicemail/meeting transcription; Voxtral Mini is slightly more accurate on the cited ranking but is a 3–4B model that competes with the LLM for memory; Parakeet v3 is the fastest CPU option.

### Gaps
- No pt-PT (European) evaluation of embeddings, rerankers or ASR was found; cited Portuguese numbers are pt-BR or unspecified.
- Exact RAM footprints and CPU throughput (docs/s, ms/query) for these embedding/reranker models were not found.
- EmbeddingGemma 2's size, licence and runtime support (Ollama/llama.cpp) were not confirmed.
- No CPU real-time-factor figures for Whisper turbo / Voxtral on a desktop CPU were found.

---

## 7. Honest limits: what small local models fail at, and which tasks fit

### Takeaway
Small local models are a good fit for **classification, routing, extraction to a schema, summarisation, RAG-grounded first-draft replies and embeddings**; they are a poor fit for long autonomous multi-step tool loops, coding agents and large-context reasoning, where practitioners report non-termination, hallucinated success, malformed calls and a usable context far below the advertised window.

### Cited Findings
- AgentFloor: routine single-tool use is reliable (≥80%) even below 5B, but two-tool chains fall below 80% and multi-step tiers below 60%; long-horizon planning ≤16% for all models — [arXiv 2605.00334](https://arxiv.org/pdf/2605.00334)
- Loop termination: Google's Gemma 4 docs reportedly acknowledge the model has no built-in loop termination and can keep calling tools after the task is done — [dev.to "Four failure modes"](https://dev.to/thlandgraf/four-failure-modes-youll-hit-running-a-local-llm-in-a-multi-step-agentic-loop-3kd9)
- Hallucinated success: models narrate an action as completed without performing it; mitigation is returning meaningful tool results instead of a bare success flag — [dev.to "Four failure modes"](https://dev.to/thlandgraf/four-failure-modes-youll-hit-running-a-local-llm-in-a-multi-step-agentic-loop-3kd9)
- Malformed calls from small models: missing required fields, wrong data types, truncated JSON at token limits, hallucinated tool names — [dev.to guardrails playbook](https://dev.to/monuminu/llm-agent-guardrails-the-engineering-playbook-for-taking-an-8b-local-model-from-53-to-99-on-18c)
- Usable context is well below the advertised window — "roughly 8K tokens on the small end, 32K in the middle" — and a full tool list eats into it — [dev.to usable context](https://dev.to/dhanush_g_/your-local-models-usable-context-is-smaller-than-its-context-window-and-memory-isnt-why-11jf)
- LOCA-bench: models are more prone to hallucinate under longer contexts — [arXiv 2602.07962](https://www.arxiv.org/pdf/2602.07962); KAMI study of 900 execution traces: model scale alone does not predict agentic robustness — [arXiv 2512.07497](https://arxiv.org/html/2512.07497v2)
- Qwen3.5 4B/9B hallucination rate 80–82% on AA-Omniscience (closed-book knowledge) — [Artificial Analysis](https://artificialanalysis.ai/articles/qwen3-5-small-models)
- Mitigations practitioners describe: move multi-item work into deterministic code ("write one tool that iterates in Python and call it once"); enforce required step order and block premature tool calls with an informative nudge — [WWT](https://www.wwt.com/blog/building-agent-systems-on-small-local-models), [dev.to guardrails playbook](https://dev.to/monuminu/llm-agent-guardrails-the-engineering-playbook-for-taking-an-8b-local-model-from-53-to-99-on-18c)
- Config pitfalls: context budget "quietly too small for an agent loop"; parallel tool calls need explicit opt-in — [dev.to coding agents](https://dev.to/dublecc/running-ai-coding-agents-locally-in-2026-what-actually-works-4ogl)
- "Autonomous agents still need 24GB+ for long runs" — [openclawdc](https://www.openclawdc.com/blog/best-local-llms-16gb-ram/)
- Latency gap: local 8–14B tool loops averaged 84–142 s per test vs 3.56 s for a small hosted model in Docker's evaluation — [Docker](https://www.docker.com/blog/local-llm-tool-calling-a-practical-evaluation/) **[>6 mo]**
- LFM3's vendor data shows tiny models' long-context weakness (RULER 128K 65.56 vs 87.11 for Qwen3.5-9B) — [Liquid AI](https://www.liquid.ai/blog/lfm3)

### Inferences
- **Good local fit on 16 GB:** email/ticket classification and priority tagging; routing to queues; entity/field extraction to JSON; language detection; short summaries; spam/abuse filtering; RAG-grounded first-draft replies for human approval; embeddings and semantic search; simple single-tool lookups (e.g., order status) under a deterministic orchestrator.
- **Needs a frontier/cloud model (or human):** multi-step autonomous workflows with ≥3 chained tools; coding agents and repository-scale edits; anything needing >16–32K tokens of live context; nuanced customer-facing pt-PT copy sent without review; tasks requiring factual recall without retrieval; high-stakes actions (refunds, account changes).
- The architecture that follows is hybrid: local model as the always-on first stage (classify/extract/draft, privacy-preserving), with escalation of the hard minority of cases to a cloud model; orchestration, retries, validation and loop limits live in code.
- Since many 2026 failures were runtime/template bugs, a small regression suite (20–50 real examples with expected JSON/tool calls) should be re-run on every model or runtime upgrade.

### Gaps
- No quantitative practitioner data specific to customer-support/email triage with 2026 small models was found (most reports are about coding agents or synthetic tool benchmarks).
- No Hacker News or r/LocalLLaMA threads surfaced in search; the practitioner evidence is from individual blog posts.
- No evidence on small-model reliability for tool calling when the conversation is in Portuguese.

---

## 8. Cost/benefit of cheap upgrades, electricity for 24/7 in Portugal, and comparison with a small cloud API

### Takeaway
In December 2026 RAM is abnormally expensive (32 GB DDR5 ≈ $350–450) so the classic "just add RAM" upgrade is poor value, while a used 12 GB RTX 3060 (~€270–305) gives a 3–5× speed-up on 9B models and is the best cheap upgrade; a 24/7 desktop idling at ~50 W costs roughly €75–95/year in Portuguese electricity, which is already more than the ~$2–25/month a small cloud model would cost for 200 emails/day — so the case for local is privacy, control and zero marginal cost, not saving money.

### Cited Findings

**Electricity (Portugal)**
- ERSE: regulated tariff rose ~1% for 2026; the Energy tariff rose a further €0.005/kWh on 1 October 2026 (annual variation 1.7%; average household bill +2.7%); reference bill for a couple with 3.45 kVA and 1,900 kWh/year: €36.82/month from January 2026; 2027 proposal: €38.31 — [ERSE 2026 tariffs](https://www.erse.pt/media/5dypdjby/comunicado-tarifas-ele_2026.pdf), [ERSE October update](https://www.erse.pt/comunicacao/comunicados/erse-atualiza-preco-da-tarifa-de-energia-no-mercado-regulado-do-setor-eletrico-2/), [Portal da Queixa](https://portaldaqueixa.com/news/eletricidade-outubro-2026-aumento-fatura)
- Regulated-market price ≈ €0.1711/kWh excl. VAT (family-of-four example); cheapest fixed-price offer cited ≈ €0.1337/kWh excl. VAT (EDP, new customers); ComparaJá August 2026 example €0.1420/kWh (EDP, 6.9 kVA) — [Literacia Financeira](https://www.literaciafinanceira.pt/artigos/preco-kwh), [ComparaJá Aug 2026](https://a.storyblok.com/f/223704/992237/12d54a9b46/cj_analise-mensal-en_agosto26.pdf)
- Average aggregated low-voltage (BTN) price around €0.1979/kWh — [Repsol](https://www.repsol.pt/particulares/assessoramento/tarifa-regulada-eletricidade/)

**Power draw**
- Mac mini M4 (16 GB/256 GB): 4 W idle per Apple; 4–6 W measured — [Apple](https://support.apple.com/103253), [ServeTheHome](https://www.servethehome.com/the-apple-mac-mini-m4-sets-the-mini-computer-standard/3/)
- N100 mini PC: ~12 W idle in Windows (Beelink EQ12); mini PCs cost roughly $10–100/year to run 24/7 — [StarryHope](https://www.starryhope.com/minipcs/mini-pc-power-cost-24-7-2026/)
- Typical mid-tier gaming desktop: 46–65 W at idle — [StarryHope](https://www.starryhope.com/minipcs/mini-pc-power-cost-24-7-2026/) **[secondary estimate; no direct measurement found]**

**Hardware prices (late 2026)**
- 32 GB (2×16) DDR5 kits: cheapest DDR5-6000 at $449.97; other kits $375–400; the same class of kit sold for $100–200 in October 2025 — AI-driven DRAM shortage — [Tom's Hardware](https://www.tomshardware.com/pc-components/ddr5/32gb-of-ddr5-6000-ram-now-costs-usd450-ai-induced-shortage-reaches-worst-milestone-yet), [Tom's Hardware](https://www.tomshardware.com/pc-components/ddr5/32gb-of-ddr5-now-costs-usd375-minimum-ai-shortage-continues-to-squeeze-pc-building)
- Some easing reported (DDR5 prices falling by up to 30% per TrendForce, shortage "likely far from over") — [Notebookcheck](https://www.notebookcheck.net/DDR5-RAM-prices-fall-by-as-much-as-30-but-memory-shortage-likely-far-from-over.1263431.0.html) **[dates of these articles not verified]**
- RTX 3060 12 GB: used listings ~€301–306 (LDLC), used average ~€267 on eBay; Spain tracker low €300 / 12-month low €268; newly re-released cards €333.64 in Germany — [LDLC](https://ldlc.com/en/product/PB00438904.html), [BestValueGPU](https://bestvaluegpu.com/en-eu/history/new-and-used-rtx-3060-price-history-and-specs/), [gpuprix Spain](https://gpuprix.com/spain/gpus/geforce-rtx-3060-12gb), [TweakTown](https://tweaktown.com/news/112400/new-geforce-rtx-3060-cards-go-on-sale-in-germany-with-prices-sitting-a-little-too-close-to-usd400/index.html)
- Mac mini M4 16 GB/256 GB: €693–772 at EU retailers (launch €699); 16 GB/512 GB €886.54 at Bechtle; one report says Apple dropped the 256 GB base model in the Netherlands — [Euronics EE](https://www.euronics.ee/en/it/desktops/desktops-/mu9d3zefsa/apple-mac-mini-2024-m4-10c-10c-16-gb-256-gb-silver-desktop-pc), [Bechtle](https://www.bechtle.com/de-en/shop/apple-mac-mini-m4-10-core-16gb-512gb--4860578--p), [Notebookcheck](https://www.notebookcheck.com/Mini-PC-Deal-Apple-Mac-Mini-mit-M4-Prozessor-16-GB-RAM-und-256-GB-SSD-im-Angebot.975910.0.html)
- Mac mini M4 performance reference: 24 GB model 17–27 tok/s on Qwen3.5-9B; 16 GB M4 ~10 tok/s (community) — [computingforgeeks](https://computingforgeeks.com/ollama-lm-studio-mlx-mac/), [oMLX](https://omlx.ai/benchmarks/39bp0btg)

**Cloud small-model API prices (per million input/output tokens)**
- GPT-5 nano $0.05/$0.40; Gemini 2.5 Flash-Lite $0.10/$0.40 (October 2026 comparison) — [IntuitionLabs](https://intuitionlabs.ai/articles/low-cost-llm-comparison)
- Claude Haiku 4.5 $1.00/$5.00 — [AnotherWrapper](https://anotherwrapper.com/llm-pricing/gemini-2.5-flash-lite/claude-haiku-4-5-20251001)
- The same IntuitionLabs page lists a "Claude Haiku 5.5" and "GPT-6 Luna" at $0.10/$0.50 — could not be corroborated from a primary source — [IntuitionLabs](https://intuitionlabs.ai/articles/low-cost-llm-comparison) **[unverified; treat as unreliable]**
- Batch APIs typically cut costs by 50% for non-time-sensitive workloads — [Morph](https://www.morphllm.com/cheapest-llm)

### Inferences
- **Electricity for 24/7 (own arithmetic):** 50 W idle × 8,760 h = 438 kWh/year → ≈ €75/year at €0.171/kWh excl. VAT, ≈ €92/year at ~€0.21 incl. 23% VAT (≈ €6–8/month). Inference load adds little for this workload (e.g., +100 W for 3 h/day ≈ 110 kWh ≈ €19–23/year). A mini-PC at 12 W ≈ 105 kWh ≈ €18–22/year; a Mac mini at ~5 W ≈ 44 kWh ≈ €8–9/year. If the PC is on anyway for other duties, the marginal cost of local inference is only the load component.
- **Cloud cost for the same job (own arithmetic; 200 items/day × 2,000 in + 400 out tokens = 12M in + 2.4M out per month):** GPT-5 nano ≈ $1.56/month; Gemini 2.5 Flash-Lite ≈ $2.16/month; Claude Haiku 4.5 ≈ $24/month (≈ $12 with batch). At 50 items/day divide by four. A cheap cloud model therefore costs less than the electricity of a dedicated always-on desktop; local wins only on data-privacy/GDPR posture, independence from providers, no per-token metering for experimentation, and offline resilience.
- **Upgrade ranking for agent workloads (16 GB DDR4/DDR5 desktop):**
  1. *Used RTX 3060 12 GB (~€270–305):* moves Qwen3.5-9B from ~8–13 t/s to ~37–55 t/s and Gemma 4 12B to ~28 t/s, frees system RAM (model lives in VRAM) so embeddings/other services fit; best value. Check PSU (≈170 W card) and case clearance. A 16 GB card (e.g., used 4060 Ti 16 GB / similar) additionally fits 14B at Q5–Q6 or larger contexts — prices not researched.
  2. *32 GB RAM:* technically unlocks Q4 MoE models (Gemma 4 26B-A4B, Qwen3.6/Qwen4-35B-A3B, Muse Glimmer, Inkling 2 Mini) at ~5–8 t/s on CPU or 18–40+ t/s with a 8–12 GB GPU, which is the biggest *quality* jump — but at $350–450 for DDR5 in the current shortage it costs more than the GPU. DDR4 pricing was not researched.
  3. *Mac mini M4 16 GB (~€700–770):* silent, ~5 W idle, ~10–17+ t/s on 9B; good as a dedicated always-on box but its 16 GB unified memory has the same model-size ceiling; 24–32 GB configurations are the meaningful step and cost more (not priced here).
  4. *N100-class mini PC:* cheapest to run but slower than the existing desktop CPU for LLMs; only sensible for embeddings/orchestration.
- With GPU + 16 GB RAM, the sweet spot stays at 9–14B dense models fully in VRAM; the 26–35B MoE class realistically needs the RAM upgrade too.

### Gaps
- No verified €/kWh figure including all fixed charges and VAT for a specific contracted power; VAT in Portugal is split (reduced rate on part of consumption), so the incl.-VAT numbers above are approximations.
- No measured idle/load wattage for a typical office desktop with/without an RTX 3060 was found (46–65 W idle is a secondary estimate).
- European (and Portuguese) retail prices for 32 GB DDR5 and DDR4 kits in December 2026 were not found; US prices only.
- Prices for used 16 GB GPUs (RTX 4060 Ti 16 GB, RX 7600 XT, Arc A770/B580-class) and for Ryzen AI / Strix Halo mini-PCs were not researched.
- Current (December 2026) official API prices for the newest small cloud models were not verified on provider pricing pages; aggregator pages show inconsistent model names.
