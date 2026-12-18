# Héritage 216

**[Live Demo](https://alaagaidi88.github.io/heritage-216/)** · Explore the map and try a rental request. Demo data stays in this browser tab.

A French-language marketplace for Tunisian clothing and craft. Visitors can discover regional traditions, find a maker and request a purchase, rental or in-store appointment.

**ASP.NET Core 10 · SQLite · JavaScript · SVG**

![Héritage 216 storefront and collection filters](docs/screenshots/collection.png)

## Explore the collection

- Filter items by audience and purchase or rental availability.
- Select one of Tunisia’s 24 governorates to explore regional clothing, sources and nearby sellers.
- Create a shop, upload a WebP product photo and submit the listing for review.
- Track requests from a customer account. Sellers can accept or decline them. The API checks accepted rentals for overlapping dates and visits for duplicate time slots.

![Regional atlas with Tunis selected](docs/screenshots/atlas.png)

## Run locally

Install the **.NET 10 SDK**. From the repository root, run

```sh
dotnet run --project aspnet/Heritage216.csproj --no-launch-profile --urls http://localhost:5178
```

Open [localhost:5178](http://localhost:5178). The server applies the SQL migrations and creates `aspnet/heritage.sqlite` on first launch. Set `HERITAGE_DATABASE` to use a separate database file. The ASP.NET version serves the checked-in frontend directly.

**Demo data.** Listings marked *Exemple* simulate confirmations in the browser. To persist a request, publish a shop listing and use a second account to request it. Requests do not collect online payments.

## Review a listing

For the first administrator, stop the local server and generate a one-time code in PowerShell 7. Keep the code private.

```powershell
$code = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)).ToLowerInvariant()
$env:ADMIN_SETUP_HASH = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($code))).ToLowerInvariant()
$code
dotnet run --project aspnet/Heritage216.csproj --no-launch-profile --urls http://localhost:5178
```

1. Create an account through **Mon compte** using an email and a password of at least 12 characters.
2. Open **Administration** in the footer and enter the code. Only the first activation succeeds. Remove the setup variable on subsequent launches.
3. In a separate browser profile, create a seller account and submit an item through **Espace boutique**.
4. Approve the pending item as administrator. Verify that a customer can request it and see the request in **Mon compte**. Sign out with **Se déconnecter**.

## Implementation

| Path | Responsibility |
| --- | --- |
| [aspnet](aspnet/) | Local HTTP API, cookie authentication, moderation and request handling |
| [dist](dist/) | Frontend source, interactive atlas, editorial content and images |
| [drizzle](drizzle/) | Ordered SQL migrations |
| [worker](worker/) | Alternative hosted adapter for D1 and ChatGPT authentication |

Local accounts and data are independent of the hosted adapter. The local setup above uses ASP.NET Core. Node.js is only needed for the alternative worker tooling.

## Credits

Each regional entry lists its references. The guide uses generated editorial illustrations. Administrative boundaries come from [geoBoundaries](https://www.geoboundaries.org/) Tunisia ADM1 under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
