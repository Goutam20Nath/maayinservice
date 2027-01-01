# Maayin

A website with a private editor at `/admin`. Its main parts are:

- `/` the main page, where visitors choose
- `/home-improvement/`
- `/home-interior/`
- `/home-improvement/work-with-us/`
- `/home-interior/work-with-us/`
- `/baby/` the Maayin Baby shop
- `/bazaar/` the Maayin Bazaar shop: traditional clothing, jewelry and crafts
- `/pets/` the Maayin Pets shop: clothes and products for dogs and cats

Everything you publish goes to GitHub, and Netlify rebuilds the site by itself, usually within a minute or two.

## Put it online

### 1. GitHub
1. Create a new repository, for example `maayin-website`.
2. Choose **uploading an existing file** and drag in everything inside this folder (the contents, not the folder itself).
3. Commit to the `main` branch.

### 2. Netlify
1. Choose **Add new project**, then **Import an existing project**, then GitHub, and pick the repository.
2. Deploy. The settings are already in `netlify.toml`.

### 3. Turn on the enquiry form
1. In Netlify, open **Forms** and select **Enable form detection**.
2. Open **Deploys** and trigger a new deploy, so Netlify finds the form.
3. Open **Forms > Submission notifications** and add an email notification with the address that should get enquiries.
   - If the address is not a member of your Netlify team, Netlify emails it a confirmation link. Nothing is forwarded until someone selects **Confirm** in that email.
   - Replying to a notification goes straight to the customer.
   - Every enquiry is also kept on the **Forms** page in Netlify.
4. Send yourself a test enquiry from the live site.

### 4. Turn on the admin page
The owner does this once. It takes about ten minutes. Nobody else needs GitHub or Netlify.

**Make a key that lets the admin page publish**
1. In GitHub, open **Settings > Developer settings > Personal access tokens > Fine-grained tokens** and select **Generate new token**.
2. Name it `Maayin admin` and choose an expiration date. Write that date in your calendar: after it, publishing stops until you make a new key.
3. Under **Repository access**, choose **Only select repositories** and pick this website's repository.
4. Under **Permissions**, give **Contents** the access **Read and write**. Leave everything else as it is.
5. Generate the token and copy it.

**Save it in Netlify**
1. Open **Project configuration > Environment variables** and add `PUBLISH_TOKEN` with the key you copied. Mark it as secret.
2. Add `ADMIN_SETUP_CODE` with a code you make up, at least 12 characters. Mark it as secret and share it with nobody.
3. Open **Deploys** and trigger a new deploy.

**Become the owner**
1. On your website, select **Admin** at the bottom of the main page.
2. Enter the setup code, your name, your email and a new password.

Do this straight after the deploy. Keep `ADMIN_SETUP_CODE` in Netlify if you want a way back in should you ever lose your password, or delete it to close that way. Whoever knows the code can become an owner.

### 5. Turn on emails to customers
Without this step tickets work, but no emails are sent. The website sends them through Resend.

1. Create an account at resend.com and add the domain `maayinservice.com`.
2. Resend shows a few DNS records. Add them where the domain is managed, next to the existing records. **Do not change or delete the existing MX and TXT records**, because they run your email. Wait until Resend says the domain is verified.
3. In Resend, create an API key that may only send. It starts with `re_`.
4. In Netlify, open **Project configuration > Environment variables** and add `RESEND_API_KEY` with that key. Mark it as secret.
5. Deploy again, then send yourself an enquiry from the website.

Emails come from the address under **Company details**. To use another address on the same domain, add `EMAIL_FROM` in Netlify, for example `hello@maayinservice.com`. Replies always go to your company address.

If an email is not sent, look in Netlify under **Logs**, **Functions**, **submission-created** or **tickets**.

## The admin page

### Team

Under **Team**, an owner adds people and chooses what each one can do.

1. Select **Add a person** and enter their name and email.
2. Choose **Full access**, or tick the tasks and the businesses they work on.
3. They get an email with a link to choose their own password. You can also copy the link and send it yourself. It works once and for 7 days.

| Task | What it opens |
| --- | --- |
| Orders, stock and reviews | Orders, inventory and reviews of the chosen shops |
| Products, services and prices | Pictures, texts and prices of the chosen businesses |
| Tickets | Requests and appointments for home improvement or interior |
| Invoices | Invoices of the chosen businesses |

People see only their own tasks and businesses, also on the dashboard. Only owners see **Settings** and **Team**. Changes to someone's access, and removing them, work at once. If someone forgets a password, open their name and select **Make a new sign-in link**. After six wrong tries in a row, an account is locked for 15 minutes.

### Open or closed

Under **Open or closed**, the owner can put the main page or any of the five businesses under construction with one click, and open it again the same way. It works within a few seconds and needs no publishing.

- Customers then get a notice in the style of that website, with your message, phone number and email address. They cannot see its pages, order, pay, review or send its form, also not from a page they already had open.
- Everyone who is signed in to the admin area still sees the pages, with a red bar on top. **See what customers see** shows the notice.
- Customer accounts, order tracking and the policies stay open. A payment page that Stripe opened before you closed the shop can still be paid.
- Closing the main page also closes vendor registration. It does not close the businesses.

This is done by `netlify/edge-functions/closed.js`, which stands in front of every page. If it cannot find out whether a website is closed, visitors get the normal page.

### How the three shops stay alike

Bazaar, Baby and Pets share one way of finding things: the header with the search bar, the category menu, the strip "Shop by category", the filters and the order of a product page. It is written once, in `core/shop.mjs` and `core/shop.css`, so a change there reaches all three. Colors, lettering, shapes and the opening of each front page belong to the shop, in `brands/`.

The two home services share their header the same way, in `core/service.mjs` and `core/service.css`, and each links to the other there. The words of that link are "Page name in the menu" on the other business's page in the admin. On every business the logo and the name are one link to its own front page; the link to the main site is at the bottom.

### Is a bulk order worth it?

**Buying** works out what one unit of a bulk order costs with everything included, what to sell it for, and what is left. It covers orders inside the United States and from other countries: freight, duty, tariffs, customs fees, damaged units, packaging, card fees and returns. Set the price by profit margin, by markup, or enter your own. **Copy to compare** starts from a saved calculation, to try another supplier or quantity.

Only owners can open it. The numbers are kept in private storage, never on GitHub. **Set this price** puts the sell price on a product; it goes live when you select **Publish**.

Duty and tariff rates are not filled in, because they depend on the product and the country and change often. The customs processing fee uses the amounts for October 2026 to September 2027. They are at the top of `static/admin/costs.js` and change every October.

### Change any text or picture

| What | Where |
| --- | --- |
| Headings, descriptions, questions, prices of consultations, colors and pictures of a page | **Settings**, then the page |
| The logo, phone, email and address | **Settings**, **Company details** |
| Products, services, their prices and photos | **Products** |
| Labels, buttons, messages, emails, invoices and vendor questions | **Words** |

Under **Words**, type a few words from the website in **Find a text** and change the box beside it. Empty a box to get the standard text back. Keep parts in braces, such as `{name}`: the website fills them in. Then select **Publish**. Only owners see this page, and publishing needs `PUBLISH_TOKEN`.

The house on Home Improvement and the dog on Pets are drawings. Add a picture under **Settings** to show that instead. The credit to Stripe under two of the policies has to stay, because their license asks for it.

### Vendors

General contractors, contractors, subcontractors, material suppliers and product sellers register at `/vendors/`. Each gets their own questions about licenses, insurance and safety. The link **Become a vendor** is at the bottom of the main page and the two service pages. Only owners can open **Vendors** in the admin.

1. **Approve.** New registrations are under **Vendors > Vendors**. **To check** lists what is missing, out of date or risky. Compare the certificates before you approve someone. They then get a link to choose a password.
2. **Send out a job.** Select **New job**, or **Ask vendors for quotes** on a ticket. Choose the work or materials you need, describe it, choose who pays for the materials and set the last day for quotes. The approved vendors who offer what you chose are listed and ticked. Untick anyone, or add others from your list. They get an email and see the job in their own area at `/vendors/area/`. To add vendors later, select **Change job**.
3. **Compare.** Quotes appear on the job as they arrive, with price, days, start, materials and insurance side by side.
4. **Choose.** The vendor you choose sees the full address and accepts or declines. After that, the others are told that someone else was chosen.

What stays secret:

- A vendor sees only their own quote. They are never told who else sent one, how many there are, or what the winner asked.
- The customer's full address and contact are shown only to the vendor you choose.
- Emails about new quotes never contain the price.
- Vendors can change or withdraw a quote until the last day. You see the earlier versions.

The trades, supplies, products and texts on the registration page are under **Settings > Vendor registration**. The questions are in `vendor-fields.mjs`. Vendors, jobs, quotes and their files are kept in Netlify Blobs, never in GitHub. Do not ask vendors for tax or bank numbers through this website.

### Dashboard

The first page after you sign in. Choose a period, a business and one of its categories, and everything on the page follows: sales, money received, money still to come, sales over time, best sellers and low stock. **Reports** saves the same figures as spreadsheets, or the page as a PDF.

- **Sales** are orders and sent or paid invoices, before tax and delivery. Cancelled orders, draft invoices and practice orders are left out. To see the dashboard working before you take real payments, select **Try with practice orders**.
- **Money received** is what was paid, with tax and delivery.
- An invoice made from an order is counted once.
- Jobs for home improvement and interior count as soon as their invoice is marked **Sent**. Pick the service from the list on the invoice, so it lands in the right category.

### Orders

Every order from the three shops appears here, paid online or not. Once emails are set up, you also get an email for each new order. Add sales made in person or by phone with **Add a sale**. Mark an order **Sent** and the customer gets an email with links to rate what they bought. Cancelling puts the products back in stock. Refund the payment itself in Stripe.

### Inventory

Select **Enter stock** and type how many you have of each size and color. From then on every order lowers the number, the shop shows when few are left, and a sold out choice cannot be bought. A product nobody has counted can be sold without a limit.

You get an email when a product falls below 20, and again only after it has been refilled. Change that number for each product under **Warn me below**. Stock changes are live at once. Price changes go out with **Publish**.

### Reviews

Only someone who bought a product can review it. Reviews appear straight away. You can reply, and you can hide one for spam, abuse, private details or being about something else. Do not hide reviews for being negative: US rules on reviews forbid presenting what is left as the full picture.

### Pictures and products
Choose a business. Select a picture to change it, or **Add product**, **Add service** or **Add photos** to upload new ones. Large photos are made smaller by themselves. Change names and prices in place. Nothing is on the website until you select **Publish**; it then takes about a minute. **Undo** and **Discard all** work until you publish.

A picture you delete is removed from the website files once nothing uses it. Earlier versions stay in the history on GitHub, and that history is public if the repository is public.

### Tickets
Every enquiry from the home improvement and interior pages becomes a ticket by itself, such as `T-2026-001`. For a request by phone, select **New ticket**. Shop orders and job applications do not become tickets.

1. The customer gets an acknowledgement with the ticket number and a private link to their progress page.
2. Open the ticket and suggest an appointment. The customer confirms it on their page or asks for another time, and you get an email with the answer.
3. Move the ticket to the next stage as the work goes on. Each time, the customer is emailed and their page is updated. Untick **Email the customer about these changes** to stay quiet.
4. **New invoice for this ticket** fills in the customer for you.

Tickets marked **New** or **Wants another time** are at the top of the list. Private notes are never shown to the customer. Everyone with a progress link can open that page, so treat it like the email it came in.

The names of the stages, and the sentence the customer reads for each, are in `static/stages.js`.

Tickets are kept in the same private storage as invoices. The enquiry also stays under **Forms** in Netlify, so delete it in both places if a customer asks you to.

### Invoices
Choose a business, pick its services or products, fill in the customer and select **Save**. The number is given by itself, such as `IMP-2026-001`. **Print or save as PDF** opens the print window: choose **Save as PDF** as the printer. **Email customer** opens your email app with the text ready; attach the PDF yourself.

- Mark an invoice **Sent**, **Paid** or **Void**. Only drafts can be deleted.
- **Download as spreadsheet** saves the list for your accountant. Do this regularly, as a backup.
- The address, the contractor registration number, the usual note, tax and days to pay are under **Settings > Company details**.
- Sales tax is only added to lines marked **Taxable**.

Invoices contain customer details, so they are kept in Netlify Blobs, which is private to this project. They are never saved in GitHub. Deleting the Netlify project deletes them.

## What you can change in Settings

| Screen | What it does |
| --- | --- |
| Services | Add, remove, hide and reorder services, and choose which page each one is on. The forms update by themselves. |
| Photo gallery | Upload, caption and reorder photos, and choose which page they are on. Give a Home Interior photo a **Wall color** and visitors can try that room at the top of the page. The first five are shown. |
| Main page | The headline, the introduction, and the name, text, photo and order of the businesses. |
| Home improvement page, Home interior page | The two main colors. Reorder, add or hide parts of each page. About, How it works, Reviews and Questions are ready but hidden. |
| Work with us (one for each side) | The application pages. Turn off **Accept applications** to hide a page and its links. |
| Maayin Baby: shop front | The shop's texts, and **Accept orders**. |
| Maayin Bazaar: shop front | The same for the bazaar. |
| Maayin Pets: shop front | The same for pets, plus the size guide. |
| Company details | Phone, email, address, hours, Pennsylvania contractor registration number, logo, social links, announcement bar and the photo shown when someone shares a link. |

The online and in-person consultation options, including the prices, are under **Home interior page > Ways to work with us**.

To change the description box or ask customers something else, open a page and then **Enquiry form**.

Each page has its own form. In Netlify they are called `enquiry` (home improvement), `interior-enquiry` (home interior), `improvement-application` and `interior-application` (work with us). An email notification set to **Any form** covers all of them.

The Work with us forms accept a CV and two work samples. Netlify allows one file per box and 8 MB per form, so the site stops at 7 MB. Files are kept with each application on the **Forms** page in Netlify. They contain personal details, so delete applications you no longer need.

## The online shops

Maayin Baby, Maayin Bazaar and Maayin Pets work the same way, and each has its own bag, products and **Accept orders** switch. One Stripe key serves them all.

Each shop starts as a preview with sample products and made-up prices. Before opening it, replace them under **products**, then turn on **Accept orders** under **shop front**.

Without online payment, orders arrive as a Netlify form called `baby-order`, `bazaar-order` or `pets-order`. You contact the customer, confirm the total and arrange payment. The order also appears under **Orders** on the admin page, and stock is lowered by itself.

### Taking payment with Stripe

1. In Stripe, open a sandbox (test mode) and copy the **secret key** that starts with `sk_test_`.
2. In Netlify, open **Project configuration**, **Environment variables**, and add `STRIPE_SECRET_KEY` with that key. Mark it as secret.
3. Deploy again. The bag now has a **Pay now** button, even while **Accept orders** is off, and every shop page says it is in test mode.
4. Pay with card `4242 4242 4242 4242`, any future date and any code. The order appears under **Payments** in the Stripe sandbox, and under **Orders** on the admin page, marked **Practice**. Practice orders do not touch stock or reports.
5. To go live, change `STRIPE_SECRET_KEY` to a live key, turn on **Accept orders** and deploy again.

Never put a secret key in GitHub. Refunds are made in Stripe.

### Sales tax

Stripe Tax works out the sales tax for the delivery address and adds it on the payment page. It only does so in states you add in Stripe, and you may only collect tax in a state after registering there.

1. Get a sales tax license from the state. In Pennsylvania this is free, at mypath.pa.gov.
2. In Stripe, open **Settings > Tax** and add your business address. Leave the shipping tax code on **Shipping**.
3. Open **Tax > Locations** and add each state where you have a license.
4. Do this in the sandbox to test, and again in live mode.

**Orders** on the admin page says which states are active, or what is missing. With a live key, customers cannot pay until Stripe Tax is set up, and you get an email if someone tries. To sell without tax, turn off **Add sales tax with Stripe Tax** under **Settings**, shop front.

Each category has a **Sales tax type** under **Products**, because some states do not tax things like clothing. A single product can have its own type under **More details**. Stripe Tax does not file your tax returns unless you pay for that.

### Customer accounts

Customers can open an account at `/account/`, from **Account** in every shop, from the bag, or from the menu on the main page. One account works in all three shops. It shows their orders and the messages you send with them, their home service requests, and an **Order again** button. Their address is filled in on the next payment, and Stripe can keep their card if they choose so. Ordering without an account still works.

Emails must be switched on (step 5), because a new account is confirmed with a 6-digit code. Earlier orders with the same email address appear in the account too. Accounts are kept in Netlify's private storage, not in GitHub.

### Policies

The refund, delivery and privacy pages are edited under **Settings > Policies**. Change the date when you change a policy. The refund and delivery pages are adapted from the Stripe Shop Terms of Use, which Stripe shares under CC BY 4.0, so keep the credit at the bottom.

If the payment page does not open, look in Netlify under **Logs**, **Functions**, **checkout**.

## Photos

The starter photos are stock photos from Unsplash (https://unsplash.com/license), loaded from Unsplash's servers. Replace them with photos of your own work when you can. Please do not copy photos from Google Images: most belong to someone, and owners do send bills.

## Logo

The logo is `static/uploads/maayin-logo.svg`. To replace it, upload another file under **Company details**. Maayin Pets shows it in deeper colors, set in `brands/pets/brand.mjs`, because the originals are pale on its yellow. Any other logo appears there as it is, on a white box.

## For developers

`node build.mjs` turns `content/*.json`, `brands/` and `static/` into `dist/`. It needs Node 22. The only package, `@netlify/blobs`, stores orders, stock, invoices, tickets, reviews and the team, and Netlify installs it by itself. The forms under **Settings** are drawn from `static/admin/schema.json`. Passwords are stored only as scrypt hashes. All fonts are free under the SIL Open Font License.

### How the code is divided

| Folder | What is in it |
| --- | --- |
| `brands/{business}/` | Everything that makes one business look and feel like itself: `brand.mjs` (its pages, header and footer), `style.css`, `fonts/` and, if needed, `script.js`. Changing one folder never changes another business. |
| `core/` | What they share and nobody sees: safe HTML, addresses and search details (`site.mjs`), services and the enquiry form (`service.mjs`, `enquiry.mjs`), products, bag and reviews (`shop.mjs`), and the working parts of the styles (`core.css`). |
| `words.js` | Puts the wording from **Words** in place of the standard texts. In the code, every small text is written as `tx('…')`; the build lists them for the admin area by itself. |
| `content/` | All texts, products and settings. The admin area saves here. |
| `static/` | The admin area, customer accounts, vendor area, tracking page and the scripts for forms and shops. |
| `netlify/` | The functions: orders, payment, accounts, emails, tickets, invoices. |
| `brands.json` | Where each business lives. |

`static/script.js` and `static/shop.js` find their way by `data-…` names, form names and field names. A new design may move them anywhere on a page, but must keep them.

To add a business: add a line to `brands.json`, copy the folder of the one that is most like it, and add its content files. A new shop also has to be added in `netlify/lib/shops.mjs`, `static/admin/areas.js` and `static/admin/schema.json`.

### Giving a business its own address

There are two ways. In both, old links such as `/baby/shop/` keep working.

**One project, several addresses.** This is the simple way: one admin area, one list of orders.

1. In Netlify, open **Domain management** and add the address, such as `baby.maayinservice.com`, as a domain alias.
2. In `brands.json`, set `"address": "https://baby.maayinservice.com"` for `baby`.
3. The build writes the rules that open the shop at that address and send visitors of the old one there. Try the front page, a product, the bag and a payment before you announce it.

Browsers keep a sign-in and a bag for one address only. Customers sign in once on each address, with the same account.

**A project of its own.** For a business that is run or sold separately.

1. In `brands.json`, set the address of `maayin`, so that links between the businesses work.
2. Create a second Netlify project from the same repository, or a copy of it, and add the environment variable `BRAND` with the name of the business, such as `baby`.
3. Add the keys this project needs (`STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `ADMIN_SETUP_CODE`, `PUBLISH_TOKEN`).

This project has its own admin area, team, customers, orders and stock. They start empty and are not shared with the main project.

### Try a change before it goes live

Upload it to a new branch on GitHub and open a pull request. Netlify adds a preview address to the pull request, and the website itself does not change until you merge. A preview uses the same storage and keys as the website, so do not place real orders in it.
