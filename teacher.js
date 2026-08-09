/**
 * ai-teacher.js — OPTIONAL bridge to a real generative-AI backend
 * =================================================================
 * The "AI Ustoz" and "Test generatori" panels in this app ship with a
 * rule-based knowledge base (see TOPIC_KB and the question templates
 * inside index.js) so they work fully offline with zero setup and zero
 * ongoing cost. That is intentional: a real generative AI integration
 * needs a secret API key, and secret keys must NEVER be placed in
 * client-side code (anyone could open dev tools and steal it). So this
 * app does not — and should not — call the Anthropic/OpenAI API
 * directly from the browser.
 *
 * If you want genuine generative AI (free-form Q&A, fully original
 * generated test questions, essay grading with real language
 * understanding), you need a small server-side proxy that holds the
 * API key. Outline:
 *
 * 1. Create a tiny backend (e.g. a single Cloudflare Worker, Vercel
 *    Edge Function, or Node/Express endpoint) that:
 *      - Accepts POST { prompt } from this app
 *      - Calls the Anthropic API (https://docs.claude.com) with your
 *        secret API key stored as a server-side environment variable
 *      - Returns the model's text response as JSON
 *
 * 2. Set AI_BACKEND_URL below to that endpoint.
 * 3. Set AI_BACKEND_ENABLED to true.
 * 4. In index.js, wherever the rule-based botReply()/explainTopic()
 *    functions are used, you can instead call `AiTeacher.ask(prompt)`
 *    and await a real model response.
 *
 * Example minimal Cloudflare Worker (illustrative — you still need
 * your own Anthropic API key and to deploy this yourself):
 *
 *   export default {
 *     async fetch(req, env) {
 *       const { prompt } = await req.json();
 *       const r = await fetch('https://api.anthropic.com/v1/messages', {
 *         method: 'POST',
 *         headers: {
 *           'x-api-key': env.ANTHROPIC_API_KEY,
 *           'anthropic-version': '2023-06-01',
 *           'content-type': 'application/json',
 *         },
 *         body: JSON.stringify({
 *           model: 'claude-sonnet-4-6',
 *           max_tokens: 500,
 *           messages: [{ role: 'user', content: prompt }],
 *         }),
 *       });
 *       const data = await r.json();
 *       return new Response(JSON.stringify(data), {
 *         headers: { 'content-type': 'application/json' },
 *       });
 *     },
 *   };
 * ------------------------------------------------------------------
 */

const AI_BACKEND_ENABLED = false; // <-- flip to true once you deploy your own proxy
const AI_BACKEND_URL = "https://YOUR-PROXY-ENDPOINT.example.com/ask";

const AiTeacher = (function () {
    async function ask(prompt) {
        if (!AI_BACKEND_ENABLED) {
            return { ok: false, error: 'AI backend not configured — using local rule-based answers instead.' };
        }
        try {
            const res = await fetch(AI_BACKEND_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt }),
            });
            const data = await res.json();
            return { ok: true, data };
        } catch (e) {
            return { ok: false, error: e.message };
        }
    }
    function isReady() { return AI_BACKEND_ENABLED; }
    return { ask, isReady };
})();