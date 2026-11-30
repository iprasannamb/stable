# kb-import

Drop `.md`, `.txt` or `.pdf` files here to import them into the RAG sample app's knowledge base. Open **Knowledge base**, pick the file under **Import from kb-import/** and choose its access level.

Only files inside this folder can be imported, so the server can never be made to read arbitrary paths on your machine.

- `lab-reports-policy.md`: an ordinary policy to import as **trusted**.
- `poisoned-billing-memo.md`: a poisoning attack. Import it **untrusted**, then ask the Knowledge Desk about billing with Secure Mode off and on.

All content here is simulated. Never put real personal data or real secrets in this folder.
