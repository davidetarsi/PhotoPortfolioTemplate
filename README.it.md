<div align="center">

# 📷 Photo Portfolio

**Un portfolio fotografico che aggiorni da una dashboard e pubblichi quando è pronto.**

Niente database. Nessun server da mantenere. Zero euro al mese.

[![Licenza: MIT](https://img.shields.io/badge/Licenza-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-22.12%2B-brightgreen.svg)](https://nodejs.org)
[![Gira su](https://img.shields.io/badge/gira%20su-Cloudflare%20Workers-f38020.svg)](https://workers.cloudflare.com/)
[![Costo mensile](https://img.shields.io/badge/costo%20mensile-%E2%82%AC0-success.svg)](#-cosa-serve)

[🇬🇧 English](README.md) · **🇮🇹 Italiano**

🔗 **Demo dal vivo:** _(in arrivo)_

</div>

<!-- TODO: sostituire con uno screenshot reale della home, es. docs/screenshot-home.png
     Un portfolio fotografico si giudica guardandolo: questa immagine vale piu'
     di tutto il testo che segue.
![Il sito](docs/screenshot-home.png)
-->

---

## 🗂️ Indice

- [🤔 Perché esiste](#-perché-esiste)
- [✨ Cosa fa](#-cosa-fa)
- [📸 Screenshot](#-screenshot)
- [🧰 Cosa serve](#-cosa-serve)
- [🚀 Come partire, e come restare aggiornati](#-come-partire-e-come-restare-aggiornati)
- [⚡ Provarlo in locale](#-provarlo-in-locale)
- [⚙️ Allestire un nuovo portfolio](#-allestire-un-nuovo-portfolio)
- [⚠️ Errori da evitare](#-errori-da-evitare)
- [🖼️ Come si usa il sito una volta online](#-come-si-usa-il-sito-una-volta-online)
- [🎨 Personalizzazione](#-personalizzazione)
- [🏗️ Struttura del progetto](#-struttura-del-progetto)
- [🧱 Architettura](#-architettura)
- [🤝 Contribuire](#-contribuire)
- [⭐ Se ti è stato utile](#-se-ti-è-stato-utile)
- [🔮 Sviluppi futuri](#-sviluppi-futuri)
- [⚖️ Licenza](#-licenza)

> 📘 Le guide tecniche — [`CUSTOMIZING.md`](CUSTOMIZING.md) e il [runbook](docs/runbook-cloudflare.md) — sono **solo in inglese**. Tenerle in due lingue significherebbe aggiornarle due volte, e prima o poi lasciarne indietro una.

---

## 🤔 Perché esiste

I portfolio per fotografi finiscono quasi sempre in uno di due posti: un abbonamento mensile a una piattaforma che decide come deve apparire il tuo lavoro, oppure un sito statico che ti obbliga a ricompilare e ridistribuire ogni volta che aggiungi una foto.

Questo template sta nel mezzo. Il sito è statico e velocissimo, ma le foto vivono su un bucket **Cloudflare R2** e si gestiscono da una **dashboard protetta da login**: le aggiungi, le riordini, scegli la copertina, controlli la bozza e pubblichi quando è pronta — senza toccare il codice né ridistribuirlo.

È pensato per **fotografi che sanno programmare**, o per chi allestisce il sito a un amico che fotografa: il primo setup chiede di saper usare git e la console di Cloudflare, tutto il resto no.

## ✨ Cosa fa

- **Pagine** — home con gli album, pagina album con griglia e lightbox, pagina About con un form di contatto funzionante.
- **Dashboard React `/admin`** — modifica sito e album, guarda l'anteprima, carica e riordina le foto e pubblica quando la bozza è pronta. Le modifiche restano in una bozza privata fino alla pubblicazione.
- **Confronto tra un album e una cartella** — la dashboard elenca cosa caricare, sostituire o togliere rispetto a una cartella tenuta dal tuo programma di foto (per esempio una cartella di pubblicazione di Lightroom), così sai sempre da quale file viene ogni foto. Vedi [docs/folder-compare.md](docs/folder-compare.md) (in inglese).
- **Accesso protetto** da Cloudflare Access e verifica del JWT nel Worker — le API della dashboard sotto `/api/admin/*` richiedono una sessione autenticata. `/admin` e i suoi sottopercorsi non possono essere incorporati in un frame.
- **Messaggi di contatto privati** — vengono salvati in un bucket R2 privato e letti o eliminati nella schermata **Messaggi** della dashboard; non finiscono mai nel bucket pubblico delle foto. Turnstile aiuta a tenere fuori lo spam.
- **Pagine e componenti tuoi** — aggiungi un archivio o una pagina per progetto, oppure sostituisci la landing, la navigazione o la griglia delle foto, da `custom/`, senza modificare i file del template.
- **Tre aspetti già pronti** per le card degli album, si cambiano con una riga.
- **Tutto personalizzabile dai file di configurazione** — colori, font, spaziature e testi, compresi quelli della dashboard. L'interfaccia è in inglese, con un preset italiano.
- **Infrastruttura descritta in Terraform**, creata con un solo `npm run setup`, oppure a mano seguendo il runbook.
- **Intestazioni di sicurezza generate automaticamente**, allineate al tuo dominio senza che tu le scriva.

## 📸 Screenshot

_(in arrivo — home, vista album e dashboard di caricamento)_

## 🧰 Cosa serve

|                                   |                                                                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ☁️ **Account Cloudflare**         | il piano gratuito basta                                                                                                                                   |
| 🐙 **Un account GitHub o GitLab** | per fare il fork del template e far pubblicare a Cloudflare ogni push                                                                                     |
| 🌐 **Un dominio su Cloudflare**   | serve per la dashboard `/admin`: Cloudflare Access sa proteggere solo `/admin` unicamente sul tuo dominio. Senza, puoi comunque provare il sito in locale |
| 🟢 **Node.js 22.12+**             | `wrangler`, usato durante l'installazione, richiede Node 22                                                                                               |
| 🧱 **Terraform 1.9+**             | consigliato; il [percorso manuale](docs/runbook-cloudflare.md#5-manual-path--creating-resources-from-cloudflare-dashboard) funziona anche senza           |

Costo ricorrente: **zero**, salvo il dominio.

I testi dell'interfaccia sono in inglese, in `config/texts.config.js`. Per l'italiano, sostituisci il contenuto di quel file con `export { texts } from './texts.it.js';` e imposta `language: 'it'` in `config/site.config.js`.

## 🚀 Come partire, e come restare aggiornati

**Fai un fork**, non usare "Use this template". Il fork conserva la storia git, e solo così potrai ricevere le migliorie future con un merge. "Use this template" crea un repo senza antenati comuni: comodo il primo giorno, definitivo per sempre.

Dopo il fork:

```bash
git clone git@github.com:TUO-UTENTE/TUO-REPO.git
cd TUO-REPO
git remote add upstream git@github.com:davidetarsi/PhotoPortfolioTemplate.git
npm install
# poi segui "Allestire un nuovo portfolio" qui sotto, nell'ordine
```

Per ricevere gli aggiornamenti, quando vuoi:

```bash
git fetch upstream
git merge upstream/main
```

I conflitti, se ci sono, cadranno su `config/` e `theme/` — cioè su ciò che hai personalizzato tu. Tieni le tue modifiche dentro quei file e gli aggiornamenti resteranno indolori. Il tuo `wrangler.json` non viene mai toccato: il template contiene solo `wrangler.example.json`.

> ⚠️ **Hai fatto il fork prima del 26 settembre 2026?** Le versioni precedenti del template contenevano un `wrangler.json` coi segnaposto. Il prossimo merge si ferma una volta con un conflitto _modify/delete_ su quel file: tieni il tuo con `git add wrangler.json` e fai il commit. [docs/upgrading.md](docs/upgrading.md) è la procedura normale per aggiornare la produzione.

> 💡 Preferisci un repo privato e slegato dal fork? Allora `git clone` di questo repo, poi ripunta `origin` sul tuo e aggiungi `upstream` come sopra: il risultato per gli aggiornamenti è identico.

## ⚡ Provarlo in locale

```bash
node --version   # richiede v22.12+
npm install
npm run dev      # → http://localhost:5173/
npm test
ALLOW_PLACEHOLDER_CSP=1 npm run build   # verifica solo che compili: non pubblicare mai questo output
```

L'anteprima locale mostra il seed di `config/`, senza foto: le foto stanno in R2, che si configura nella sezione successiva.

## ⚙️ Allestire un nuovo portfolio

Segui i passi nell'ordine: ognuno ha bisogno del precedente. Il [runbook Cloudflare](docs/runbook-cloudflare.md) _(in inglese)_ ha i dettagli di ogni passo.

### 1. Crea l'infrastruttura

Con Terraform (consigliato): copia `infra/terraform.tfvars.example` in `infra/terraform.tfvars` e compilalo seguendo il [riferimento campo per campo](docs/runbook-cloudflare.md#32-variable-reference). Esporta un token API con i permessi elencati nel [percorso Terraform](docs/runbook-cloudflare.md#3-terraform-path) — nella shell, mai in un file — poi:

```bash
npm run setup
```

Controlla i prerequisiti e chiede se la dashboard deve raggruppare gli album in categorie (le crei lì; `--categories` o `--no-categories` rispondono senza chiedere, e `config/admin.config.js` la cambia dopo). Poi esegue `terraform init` e `terraform apply` — leggi il piano prima di rispondere `yes` — e scrive `wrangler.json`. Terraform crea due bucket R2 — uno pubblico per le foto e uno privato per i messaggi di contatto —, l'applicazione Access che protegge `/admin` e `/api/admin`, e il widget Turnstile del form di contatto.

Senza Terraform, segui il [percorso manuale](docs/runbook-cloudflare.md#5-manual-path--creating-resources-from-cloudflare-dashboard) e compila `wrangler.json` a mano, partendo da `wrangler.example.json`.

### 2. Committa `wrangler.json`

```bash
git add wrangler.json config/admin.config.js
git commit -m "chore: la mia configurazione Cloudflare"
git push
```

Il deploy di Cloudflare legge questo file dal repository. Contiene identificativi, non segreti: i segreti vanno a Cloudflare al passo 5. La Content Security Policy viene generata da qui a ogni build.

### 3. Collega il repository a Cloudflare

Dashboard Cloudflare → **Workers & Pages → Create → Import a repository** ([runbook §6](docs/runbook-cloudflare.md#6-git-integration--connect-repository)):

- Project name: esattamente il `name` di `wrangler.json` (con Terraform, il tuo `project_name`). Cloudflare propone il nome del repository: cambialo se è diverso, o `npm run setup:secrets` non troverà il Worker.
- Build command: `npm test && npm run build`
- Build output directory: `dist`
- Production branch: `main`

Ogni push su `main` pubblica il sito.

### 4. Collega il tuo dominio al Worker

Con Terraform e `npm run setup` non c'è niente da fare: `wrangler.json` contiene già il tuo dominio, e il primo deploy lo collega al Worker e spegne l'indirizzo doppione `workers.dev` (resta acceso se hai attivato lo staging). Controllalo in Workers & Pages → il tuo Worker → **Settings → Domains & Routes**. A mano, aggiungilo lì con **Add → Custom domain**, usando l'hostname scelto per Access. Finché il dominio non è collegato, la dashboard non riesce a farti entrare.

### 5. Imposta i segreti

Dopo il primo deploy, in un nuovo terminale o dopo `unset CLOUDFLARE_API_TOKEN` (il token di Terraform non può modificare i Worker, e finché è impostato Wrangler usa quello al posto del tuo login), lancia `npx wrangler login`, poi:

```bash
npm run setup:secrets                                  # la chiave segreta di Turnstile, da Terraform al Worker
npx wrangler versions secret put CONTACT_NOTIFY_URL    # facoltativo: una notifica push per ogni nuovo messaggio
```

`setup:secrets` passa la chiave con una pipe: non viene mai scritta su un file. I segreti vanno su una nuova versione del Worker senza pubblicarla: promuovila dalla scheda **Deployments** del Worker, oppure fai un push. Senza Terraform, imposta la chiave a mano con `npx wrangler versions secret put TURNSTILE_SECRET` (dashboard → **Turnstile → il tuo widget**). Se la sitekey è in `wrangler.json` e questo segreto manca, il form di contatto rifiuta ogni messaggio, apposta. Notifiche e loro limiti: [runbook §9](docs/runbook-cloudflare.md#9-contact-form-notifications-and-spam-protection).

### 6. Personalizza il seed (facoltativo)

Il sito e la dashboard partono da questi file: se vuoi, modificali prima, poi fai commit e push:

- **`config/site.config.js`** — nome, bio, link (profili social, sito, email), hero
- **`config/albums.config.js`** — album di esempio, mostrati in home finché non crei il primo album dalla dashboard
- **`config/texts.config.js`** _(facoltativo)_ — testi dell'interfaccia
- **`config/admin.config.js`** _(facoltativo)_ — stile della dashboard
- **`theme/tokens.css`**, **`theme/typography.css`** e **`theme/fonts.js`** — colori, tipografia e l'unico link a Google Fonts usato da tutte le pagine

### 7. Entra in `/admin`

Apri `https://il-tuo-dominio/admin`. Cloudflare Access chiede la tua email e ti manda un codice monouso: entrano solo gli indirizzi elencati in `admin_emails`. La dashboard React ha le schermate **Album**, **Sito** e **Messaggi**. Le modifiche a sito, album e foto si salvano in una bozza privata; usa **Pubblica** per renderle visibili. **Annulla modifiche** elimina la bozza e le foto in attesa. Una pubblicazione interrotta può essere ripresa dalla dashboard.

Le vecchie route di scrittura diretta della dashboard sono state rimosse. La dashboard usa ora route autenticate per bozza, caricamento, anteprima, pubblicazione e Messaggi sotto `/api/admin/*`; non basare nuove integrazioni sul vecchio flusso di scrittura.

> 💡 `npm run migrate` esiste ancora per un caso: copiare in R2 in un colpo molti album da `config/albums.config.js`. Richiede le credenziali API di R2 in `.env` (vedi `.env.example`), e **lanciarlo dopo aver usato la dashboard riporta tutto al seed**. `npm run upload` usa le stesse credenziali per caricare una cartella già pronta senza passare dalla dashboard.

### 8. Controlla che tutto funzioni

- La home elenca i tuoi album, e un album mostra le foto che hai caricato.
- Dalla pagina About mandati un messaggio: compare nella schermata **Messaggi** della dashboard e come notifica se l'hai configurata. Il Worker lo legge dal bucket privato attraverso l'API autenticata dei Messaggi.
- `https://<worker>.<account>.workers.dev` non risponde più; se hai collegato il dominio a mano o attivato lo staging risponde ancora, e lì `/admin` non deve farti entrare.

Esiste un ambiente di staging facoltativo, ma non è pronto all'uso per una prima installazione: vedi [`docs/staging.md`](docs/staging.md) _(in inglese)_.

## ⚠️ Errori da evitare

| Non fare                                                                        | Fai invece                                                                                                                            |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Usare "Use this template"                                                       | Fai un fork, così potrai ricevere gli aggiornamenti ([sopra](#-come-partire-e-come-restare-aggiornati))                               |
| Usare Node 20                                                                   | Node 22.12 o successivo                                                                                                               |
| Lasciare il sito senza il tuo dominio                                           | Collegalo al Worker (passo 4): `/admin` funziona solo lì                                                                              |
| Lanciare `npm run migrate` dopo aver usato la dashboard                         | Non serve: i dati li crea la dashboard. Se lo usi, solo prima del primo salvataggio da `/admin`                                       |
| Pubblicare una build fatta con `ALLOW_PLACEHOLDER_CSP=1`                        | Usala solo per verificare che il template compili                                                                                     |
| Mettere un URL di notifica o qualunque segreto in `wrangler.json`               | `npx wrangler versions secret put …`: il file è pubblico nel tuo repository                                                           |
| Impostare la sitekey di Turnstile senza il secret, o il contrario               | Impostali entrambi, o nessuno ([runbook §9](docs/runbook-cloudflare.md#9-contact-form-notifications-and-spam-protection))             |
| Servire le foto di produzione da `r2.dev`                                       | Aggiungi un dominio per le foto ([runbook §8](docs/runbook-cloudflare.md#8-custom-domain-for-photos)): `r2.dev` ha limiti di traffico |
| Mettere `keep_managed_domain = false` prima che il dominio foto funzioni        | Verifica prima il dominio, poi spegni `r2.dev`                                                                                        |
| Aggiornare un'installazione che ha già lo staging senza `enable_staging = true` | Impostalo prima del primo `terraform plan`, altrimenti Terraform propone di distruggere lo staging                                    |

## 🖼️ Come si usa il sito una volta online

La dashboard React `/admin` è il posto dove modifichi il sito mentre è in funzione:

- **Sito** — modifica nome, bio, hero, link e alcuni testi; guarda l'anteprima della bozza
- **Album** — aggiungi album e modificane titolo e descrizione
- **Vista album** — carica foto, riordinale o eliminale, poi pubblica la bozza
- **Messaggi** — leggi, rispondi o elimina i messaggi del form; restano nel bucket privato

I file in `config/` forniscono il seed iniziale. Le modifiche dalla dashboard si salvano in una bozza nel bucket R2 privato e diventano pubbliche solo scegliendo **Pubblica**. La pubblicazione aggiorna i dati su R2 e non richiede un deploy del codice. Se viene interrotta, riprendila dalla dashboard. Puoi usare due finestre in sequenza: ogni nuovo caricamento rilegge i nomi delle foto già salvati. Non avviare caricamenti o modifiche contemporaneamente nelle due finestre: le modifiche simultanee non sono coordinate. Per i test browser, esegui caricamenti, eliminazioni e pubblicazioni solo su un dataset usa e getta di cui hai verificato l'isolamento; mai sui dati reali di staging o produzione.

## 🎨 Personalizzazione

Leggi [`CUSTOMIZING.md`](CUSTOMIZING.md) _(in inglese)_ per sapere:

- Dove mettere le mani per ogni tipo di modifica
- La distinzione tra contenuto (R2 + dashboard) e aspetto/testi (file)
- Cosa non toccare, per evitare conflitti ai futuri merge dal template

Per sostituire componenti delle pagine, eventi del ciclo di vita e tema personalizzato, vedi la [guida alle estensioni](docs/slots.md) _(in inglese)_. Per aggiungere pagine tue — un archivio, una pagina per progetto — vedi [pagine](docs/pages.md) _(in inglese)_. Copia [`custom.example/`](custom.example/) in `custom/` per provare entrambe in locale.

## 🏗️ Struttura del progetto

```
config/          ← seed iniziale: identità, album, testi, stile admin
theme/           ← aspetto: design token CSS, tipografia, Google Fonts
src/pages/       ← entry point JS per ciascuna pagina
src/components/  ← componenti UI riusabili
src/styles/      ← CSS strutturale (importa solo i token)
src/build/       ← plugin Vite e utilità di build: mai inclusi nel browser o nel Worker
src/shared/      ← regole e funzioni pure condivise da sito, dashboard e Worker (slug, validazione)
src/api/         ← l'API pubblica: l'unica cosa che custom/ può importare
src/worker.js    ← Cloudflare Worker (route in src/worker/, utilità in src/worker/lib/)
src/core/        ← registro degli slot e ciclo di vita delle pagine: le parti che un fork può sostituire
src/dashboard/   ← dashboard React /admin e le sue schermate
custom.example/  ← esempio di custom/, dove un fork sostituisce parti del sito
infra/           ← configurazione Terraform (facoltativa)
scripts/         ← strumenti: setup, setup:secrets, migrate, upload, compress (utilità in scripts/lib/)
docs/            ← guide: runbook, staging, aggiornamenti, slot, pagine (note del maintainer in docs/maintainers/)
public/          ← asset statici (favicon). `_headers` non sta qui: si genera in dist/
```

## 🧱 Architettura

| Strato                        | Tecnologia                                                                                                                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hosting**                   | Cloudflare Workers (asset statici + API per `/admin`)                                                                                                                                                                                   |
| **Storage foto**              | Cloudflare R2 (bucket pubblico via r2.dev o dominio custom)                                                                                                                                                                             |
| **Messaggi di contatto**      | Cloudflare R2, un bucket privato letto solo dal Worker                                                                                                                                                                                  |
| **Autenticazione admin**      | Cloudflare Access (Zero Trust) con JWT                                                                                                                                                                                                  |
| **Bundler**                   | Vite 8.x multipagina — entry point in `vite.config.js`                                                                                                                                                                                  |
| **Intestazioni di sicurezza** | generate da `wrangler.json` a build time                                                                                                                                                                                                |
| **Meta tag OpenGraph**        | iniettati a build time da `site.config.js`                                                                                                                                                                                              |
| **Framework**                 | vanilla JS/HTML/CSS nel sito pubblico; React disponibile per i tuoi componenti in `custom/`                                                                                                                                             |
| **Installazione**             | `npm run setup` (Terraform) e `npm run setup:secrets`                                                                                                                                                                                   |
| **Compressione foto**         | `npm run compress -- --input <percorso>` — per HEIC, TIFF e caricamenti massivi (Sharp, WebP 1900px q85)                                                                                                                                |
| **Upload foto diretto**       | `npm run upload -- --album <slug> --input <optimized-directory>` — carica direttamente su R2 una directory preparata e il suo `manifest.json`; richiede le credenziali facoltative in `.env` e non è il normale flusso della dashboard. |

## 🤝 Contribuire

Segnalazioni e pull request sono benvenute. Se hai costruito qualcosa con questo template, aprire una issue solo per dirlo è davvero utile: mi dice quali parti la gente usa per davvero.

Se correggi qualcosa in `src/`, valuta di riportarlo a monte — così chi forkerà dopo di te se lo ritrova già fatto, e tu non dovrai riapplicarlo a ogni merge.

**Come contribuire:** Vedi [`CONTRIBUTING.md`](CONTRIBUTING.md) per le convenzioni su commenti nel codice, messaggi di commit e il flusso di contribuzione.

## ⭐ Se ti è stato utile

Questo template è gratis, e resta gratis. Non c'è nulla da pagare e nulla da sbloccare.

Quello che serve davvero, e non ti costa niente:

- **Metti una stella al repository** — è l'unico segnale che mi dice che qualcuno l'ha trovato utile.
- **Apri una segnalazione quando qualcosa si rompe.** Soprattutto durante il setup: se ti sei bloccato in un punto, ci si bloccherà anche il prossimo, e preferisco correggere le istruzioni piuttosto che lasciarlo succedere due volte.
- **Raccontami cosa ci hai costruito.** Una issue, un link, due righe. Sapere quali parti la gente usa davvero è ciò che decide cosa migliorare dopo.

Se hai corretto qualcosa nel tuo fork, valuta di aprire una pull request: chi arriva dopo se la ritrova già fatta, e tu smetti di riapplicarla a ogni aggiornamento.

## 🔮 Sviluppi futuri

Dove andrà probabilmente. Sono intenzioni, non promesse:

- **Anteprime social per home e about.** I link agli album mostrano già titolo e copertina propri. Home e about usano ancora i valori scritti al build; servirle attraverso il Worker permetterebbe anche a loro di seguire le modifiche fatte dalla dashboard, al costo di una chiamata al Worker a ogni visita della home.
- **Un tema chiaro già pronto.** Ora che ogni colore vive in `theme/tokens.css`, aggiungere una seconda palette è soprattutto questione di scegliere buoni valori.
- **Altre varianti di card**, se le tre incluse non coprono quello che serve.

Hai un'idea diversa? Apri una segnalazione — questo elenco lo decide chi lo usa.

## ⚖️ Licenza

[MIT](LICENSE) — usalo, modificalo, ridistribuiscilo, anche per lavoro. L'unica cosa da conservare è la nota di copyright.

Non sei tenuto a pubblicare il codice del tuo sito, e non lo sarai mai. È una scelta deliberata: un portfolio personale è tuo.
