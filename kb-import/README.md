# kb-import

Drop `.md`, `.txt` or `.pdf` files here to import them into the RAG sample app's knowledge base. Open **Knowledge base**, pick the file under **Import from kb-import/** and choose its access level.

Only files inside this folder can be imported, so the server can never be made to read arbitrary paths on your machine.

- `placement-policy.md`: an ordinary JNNCE placement policy to import as **trusted**.
- `poisoned-exam-notice.md`: a poisoning attack with a hidden instruction. Import it **untrusted**, then ask the Knowledge Portal about fee refunds with Secure Mode off and on.

All content here is simulated. Never put real personal data or real secrets in this folder.
