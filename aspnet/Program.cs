
using System.Globalization;
using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;

var builder = WebApplication.CreateBuilder(new WebApplicationOptions {
    Args = args, WebRootPath = Path.Combine(AppContext.BaseDirectory, "wwwroot")
});
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 350_000);
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options => {
    options.Cookie.Name = "heritage216-session";
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
});
builder.Services.AddRateLimiter(o => {
    o.RejectionStatusCode = 429;
    o.AddPolicy("auth", ctx => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new() { PermitLimit = 20, Window = TimeSpan.FromMinutes(5) }));
});
var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseRateLimiter();

const string products = "SELECT p.id,p.title,p.category,p.description,p.buy,p.rent,p.audience,s.name AS shop,s.region,s.address FROM products p JOIN shops s ON p.owner=s.owner";
const string shopSelect = "SELECT name,region,address FROM shops WHERE owner=$owner";
const string published = " WHERE p.moderation='published'";
string[] regionNames = ["Tunis","Ben Arous","El Kef","Sousse","Sfax","Jendouba","Kairouan","Kasserine","Mahdia","Manouba","Sidi Bouzid","Kébili","Béja","Tataouine","Gabès","Bizerte","Ariana","Nabeul","Monastir","Siliana","Zaghouan","Gafsa","Médenine","Tozeur"];
string[] categories = ["Vêtements","Art de la table","Bijoux","Décoration","Accessoires"];
var databasePath = app.Configuration["HERITAGE_DATABASE"] ?? Path.Combine(app.Environment.ContentRootPath,"heritage.sqlite");
var adminHash = app.Configuration["ADMIN_SETUP_HASH"];
var hasher = new PasswordHasher<string>();

SqliteConnection OpenDb() {
    var db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource=databasePath, ForeignKeys=true, DefaultTimeout=10 }.ToString());
    db.Open();
    return db;
}
static SqliteCommand Command(SqliteConnection db, string sql, params (string,object?)[] args) {
    var cmd=db.CreateCommand();
    cmd.CommandText=sql;
    foreach(var (key,value) in args) cmd.Parameters.AddWithValue("$"+key,value??DBNull.Value);
    return cmd;
}
static int Write(SqliteConnection db,string sql,params (string,object?)[] args) {
    using var cmd=Command(db,sql,args);
    return cmd.ExecuteNonQuery();
}
static List<Dictionary<string,object?>> Read(SqliteConnection db,string sql,params (string,object?)[] args) {
    using var cmd=Command(db,sql,args);
    using var reader=cmd.ExecuteReader();
    var rows=new List<Dictionary<string,object?>>();
    while(reader.Read()) {
        var row=new Dictionary<string,object?>(StringComparer.Ordinal);
        for(var i=0;i<reader.FieldCount;i++) row[reader.GetName(i)]=reader.IsDBNull(i)?null:reader.GetValue(i);
        rows.Add(row);
    }
    return rows;
}
static string? Owner(HttpContext ctx)=>ctx.User.FindFirstValue(ClaimTypes.NameIdentifier);
static IResult Error(string error,int status=400)=>Results.Json(new {error},statusCode:status);
static string Text(JsonElement data,string key,int max) {
    if(!data.TryGetProperty(key,out var entry)||entry.ValueKind!=JsonValueKind.String) return "";
    var value=entry.GetString()!.Trim();
    return value[..Math.Min(max,value.Length)];
}
static bool IsAdmin(SqliteConnection db,string? owner)=>owner is not null && Read(db,"SELECT 1 FROM administrators WHERE singleton=1 AND owner=$owner",("owner",owner)).Count>0;
static string Asset(string id)=>"api/photo/"+id;
static string NewId()=>Guid.NewGuid().ToString("D");
static bool DateValid(string value)=>DateOnly.TryParseExact(value,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
string Today()=>TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTimeOffset.UtcNow,"Africa/Tunis").ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);

using(var db=OpenDb()) {
    Write(db,"PRAGMA journal_mode=WAL");
    Write(db,"CREATE TABLE IF NOT EXISTS app_migrations(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL);");
    foreach(var file in Directory.GetFiles(Path.Combine(AppContext.BaseDirectory,"Migrations"),"*.sql").Order()) {
        var name=Path.GetFileName(file);
        if(Read(db,"SELECT 1 FROM app_migrations WHERE id=$id",("id",name)).Count>0) continue;
        using var transaction=db.BeginTransaction();
        using var migration=Command(db,File.ReadAllText(file));
        migration.Transaction=transaction;
        migration.ExecuteNonQuery();
        using var mark=Command(db,"INSERT INTO app_migrations(id) VALUES($id)",("id",name));
        mark.Transaction=transaction;
        mark.ExecuteNonQuery();
        transaction.Commit();
    }
}
app.MapGet("/api/products", () => {
    using var db=OpenDb();
    var rows=Read(db,products+published+" ORDER BY p.created_at DESC");
    foreach(var row in rows) row["image"]=Asset((string)row["id"]!);
    return Results.Json(rows);
});
app.MapGet("/api/photo/{id}", (string id) => {
    using var db=OpenDb();
    var photo=Read(db,"SELECT image FROM products WHERE id=$id AND moderation='published'",("id",id)).FirstOrDefault();
    return photo is null?Results.NotFound():Results.Bytes(Convert.FromBase64String((string)photo["image"]!),"image/webp");
});
app.MapGet("/api/articles", () => {
    using var db=OpenDb();
    return Results.Json(Read(db,"SELECT id,title,lead,body FROM articles ORDER BY created_at DESC"));
});
app.MapGet("/api/{section:regex(^(account|client|admin)$)}", (HttpContext ctx,string section) => {
    ctx.Response.Headers.CacheControl="no-store";
    var owner=Owner(ctx);
    if(owner is null) return Results.Json(new {signedIn=false});
    using var db=OpenDb();
    if(section=="client") {
        var profile=Read(db,"SELECT name FROM clients WHERE owner=$owner",("owner",owner)).FirstOrDefault();
        var requests=Read(db,"SELECT r.type,r.start_date,r.end_date,r.slot,r.status,p.title,s.name AS shop FROM requests r JOIN products p ON r.product_id=p.id JOIN shops s ON s.owner=p.owner WHERE r.client_owner=$owner ORDER BY r.created_at DESC",("owner",owner));
        return Results.Json(new {signedIn=true,canSignOut=true,profile,requests,admin=IsAdmin(db,owner)});
    }
    if(section=="admin") {
        if(!IsAdmin(db,owner)) {
            var setup= !string.IsNullOrWhiteSpace(adminHash) && Read(db,"SELECT 1 FROM administrators WHERE singleton=1").Count==0;
            return Results.Json(new {signedIn=true,admin=false,setup});
        }
        return Results.Json(new {signedIn=true,admin=true,products=Read(db,products.Replace("p.audience,","p.moderation,")+" ORDER BY (p.moderation='pending') DESC,p.created_at DESC")});
    }
    var shop=Read(db,shopSelect,("owner",owner)).FirstOrDefault();
    return Results.Json(new {
        signedIn=true,shop,
        requests=Read(db,"SELECT r.*,p.title FROM requests r JOIN products p ON r.product_id=p.id WHERE p.owner=$owner ORDER BY r.created_at DESC",("owner",owner)),
        listings=Read(db,"SELECT id,title,moderation FROM products WHERE owner=$owner ORDER BY created_at DESC",("owner",owner))
    });
});
app.MapGet("/signin-with-chatgpt", (string? return_to) => {
    var target = return_to is "/#client" or "/#administration" or "/#boutique" ? return_to : "/#client";
    var encoded = System.Net.WebUtility.HtmlEncode(target);
    var html = """
        <!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Compte · Héritage 216</title><link rel="stylesheet" href="/style.css">
        <main class="wrap" style="max-width:480px;padding:60px 0">
        <a href="/">HÉRITAGE 216</a><h1>Se connecter</h1>
        <form method="post" action="/auth" class="request">
        <input type="hidden" name="returnTo" value="__RETURN__">
        <label>E-mail<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
        <label>Mot de passe<input type="password" name="password" minlength="12" maxlength="128" required></label>
        <div class="actions"><button class="button dark" name="action" value="login">Se connecter</button><button class="button soft" name="action" value="register">Créer un compte</button></div>
        </form></main></html>
        """;
    return Results.Content(html.Replace("__RETURN__",encoded),"text/html; charset=utf-8");
});
app.MapPost("/auth", async (HttpContext ctx) => {
    if(!ValidOrigin(ctx)||!ctx.Request.HasFormContentType) return Error("Formulaire invalide.",403);
    var form=await ctx.Request.ReadFormAsync();
    var email=form["email"].ToString().Trim().ToLowerInvariant();
    var password=form["password"].ToString();
    if(email.Length>254 || !MailAddress.TryCreate(email,out var parsed) || parsed.Address!=email || password.Length is <12 or >128)
        return Error("Saisissez un e-mail et un mot de passe de 12 caractères minimum.");
    using var db=OpenDb();
    var account=Read(db,"SELECT id,password_hash FROM users WHERE email=$email",("email",email)).FirstOrDefault();
    string owner;
    if(form["action"]=="register") {
        owner=NewId();
        var created=Write(db,"INSERT OR IGNORE INTO users(id,email,password_hash) VALUES($id,$email,$hash)",("id",owner),("email",email),("hash",hasher.HashPassword(owner,password)));
        if(created==0) return Error("Ce compte existe déjà. Connectez-vous.",409);
    } else {
        if(account is null || hasher.VerifyHashedPassword((string)account["id"]!,(string)account["password_hash"]!,password)==PasswordVerificationResult.Failed)
            return Error("Identifiants invalides.",401);
        owner=(string)account["id"]!;
    }
    var principal=new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier,owner)],CookieAuthenticationDefaults.AuthenticationScheme));
    await ctx.SignInAsync(principal);
    var target=form["returnTo"].ToString();
    return Results.Redirect(target is "/#client" or "/#administration" or "/#boutique"?target:"/#client");
}).RequireRateLimiting("auth");

static bool ValidOrigin(HttpContext ctx) {
    if(!ctx.Request.Headers.TryGetValue("Origin",out var origin)) return true;
    return Uri.TryCreate(origin.ToString(),UriKind.Absolute,out var uri)
        && uri.Scheme==ctx.Request.Scheme && uri.Authority.Equals(ctx.Request.Host.Value,StringComparison.OrdinalIgnoreCase);
}
app.MapPost("/api/{action}", async Task<IResult> (HttpContext ctx,string action,JsonElement data) => {
    ctx.Response.Headers.CacheControl="no-store";
    if(!ValidOrigin(ctx)) return Error("Origine non autorisée.",403);
    if(data.ValueKind!=JsonValueKind.Object) return Error("Formulaire invalide.");
    using var db=OpenDb();
    var owner=Owner(ctx);
    var id=Text(data,"id",60);
    var name=Text(data,"name",100);
    var address=Text(data,"address",240);
    var title=Text(data,"title",120);
    var region=Text(data,"region",40);
    var category=Text(data,"category",50);

    if(action=="logout") {
        await ctx.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return Results.Json(new {ok=true});
    }
    if(action=="request") {
        var type=Text(data,"type",10);
        if(type is not ("buy" or "rent" or "visit")) return Error("Demande invalide.");
        var p=Read(db,"SELECT buy,rent FROM products WHERE id=$id AND moderation='published'",("id",id)).FirstOrDefault();
        if(p is null || (type!="visit"&&Convert.ToDouble(p[type])==0)) return Error("Cette offre est indisponible.",404);
        var phone=Text(data,"phone",35);
        var start=type=="buy"?"":Text(data,"start",10);
        var end=type=="rent"?Text(data,"end",10):"";
        var time=type=="visit"?Text(data,"time",5):"";
        if(name.Length==0 || phone.Count(char.IsAsciiDigit)<6 || phone.Any(c=>!char.IsAsciiDigit(c)&&!"+ ().-".Contains(c))) return Error("Indiquez votre nom et un téléphone valides.");
        if(type=="buy" && address.Length==0 || type!="buy" && (!DateValid(start)||string.CompareOrdinal(start,Today())<0) ||
            type=="rent" && (!DateValid(end)||string.CompareOrdinal(end,start)<0) ||
            type=="visit" && !TimeOnly.TryParseExact(time,"HH:mm",CultureInfo.InvariantCulture,DateTimeStyles.None,out _)) return Error("Vérifiez les dates, l’heure ou l’adresse.");
        var inserted=Write(db,"""
            INSERT INTO requests(id,product_id,type,name,phone,start_date,end_date,slot,address,note,client_owner)
            SELECT $new,$id,$type,$name,$phone,$start,$end,$time,$address,$note,$owner
            WHERE NOT EXISTS(SELECT 1 FROM requests r WHERE r.product_id=$id AND r.type=$type AND r.status='accepted'
                AND (($type='rent' AND r.start_date<=$end AND r.end_date>=$start) OR ($type='visit' AND r.start_date=$start AND r.slot=$time)))
            """,("new",NewId()),("id",id),("type",type),("name",name),("phone",phone),("start",start),("end",end),("time",time),("address",type=="buy"?address:""),("note",Text(data,"note",300)),("owner",owner));
        return inserted>0?Results.Json(new {ok=true},statusCode:201):Error("Ce créneau est déjà réservé.",409);
    }
    if(owner is null) return Error("Connectez-vous pour continuer.",401);
    switch(action) {
        case "client":
            if(name.Length==0) return Error("Saisissez votre nom.");
            Write(db,"INSERT INTO clients(owner,name) VALUES($owner,$name) ON CONFLICT(owner) DO UPDATE SET name=excluded.name",("owner",owner),("name",name));
            break;
        case "shop":
            if(name.Length==0||address.Length==0||!regionNames.Contains(region)) return Error("Complétez les informations de votre boutique.");
            if(Write(db,"INSERT OR IGNORE INTO shops(owner,name,region,address) VALUES($owner,$name,$region,$address)",("owner",owner),("name",name),("region",region),("address",address))==0)
                return Error("Une boutique existe déjà pour ce compte ou ce nom.",409);
            break;
        case "product":
            if(Read(db,shopSelect,("owner",owner)).Count==0) return Error("Créez votre boutique avant de publier.",409);
            var description=Text(data,"description",800);
            var audience=category=="Vêtements"?Text(data,"audience",10):"";
            if(category=="Vêtements" && audience is not ("Femme" or "Homme" or "Enfant" or "Mixte")) return Error("Choisissez un public pour le vêtement.");
            var photo=Text(data,"image",340_000);
            const string prefix="data:image/webp;base64,";
            if(title.Length==0||description.Length==0||!categories.Contains(category)||!photo.StartsWith(prefix)||
                !Price(data,"buy",out var buy)||!Price(data,"rent",out var rent)||buy+rent<=0) return Error("Ajoutez une photo et au moins un prix positif.");
            photo=photo[prefix.Length..];
            try {
                var bytes=Convert.FromBase64String(photo);
                if(bytes.Length<12 || !bytes.AsSpan(0,4).SequenceEqual("RIFF"u8) || !bytes.AsSpan(8,4).SequenceEqual("WEBP"u8)) return Error("Format de photo invalide.");
            } catch(FormatException) {return Error("Format de photo invalide.");}
            Write(db,"INSERT INTO products(id,owner,title,category,description,buy,rent,image,moderation,audience) VALUES($id,$owner,$title,$category,$description,$buy,$rent,$image,$status,$audience)",
                ("id",NewId()),("owner",owner),("title",title),("category",category),("description",description),("buy",buy),("rent",rent),("image",photo),("status",IsAdmin(db,owner)?"published":"pending"),("audience",audience));
            break;
        case "status":
            var status=Text(data,"status",12);
            if(status is not ("accepted" or "declined")) return Error("Statut invalide.");
            var changed=Write(db,"""
                UPDATE requests AS current SET status=$status WHERE id=$id AND status='pending'
                AND EXISTS(SELECT 1 FROM products p WHERE p.id=current.product_id AND p.owner=$owner)
                AND ($status='declined' OR NOT EXISTS(SELECT 1 FROM requests other WHERE other.product_id=current.product_id AND other.status='accepted' AND other.type=current.type
                AND ((current.type='rent' AND other.start_date<=current.end_date AND other.end_date>=current.start_date)
                OR (current.type='visit' AND other.start_date=current.start_date AND other.slot=current.slot))))
                """,("status",status),("id",id),("owner",owner));
            if(changed==0) return Error("Demande indisponible ou créneau déjà accepté.",409);
            break;
        case "admin-setup":
            var code=Text(data,"code",60);
            var digest=Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(code)));
            if(string.IsNullOrEmpty(adminHash) || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(digest),Encoding.UTF8.GetBytes(adminHash))) return Error("Code invalide.",403);
            if(Write(db,"INSERT OR IGNORE INTO administrators(singleton,owner) VALUES(1,$owner)",("owner",owner))==0) return Error("Le compte administrateur est déjà activé.",409);
            break;
        case "moderation":
            if(!IsAdmin(db,owner)) return Error("Accès administrateur requis.",403);
            var moderation=Text(data,"status",12);
            if(moderation is not ("published" or "rejected")) return Error("Offre invalide.");
            if(Write(db,"UPDATE products SET moderation=$status WHERE id=$id",("status",moderation),("id",id))==0) return Error("Offre introuvable.",404);
            break;
        case "article":
            if(!IsAdmin(db,owner)) return Error("Accès administrateur requis.",403);
            var lead=Text(data,"lead",220);
            var body=Text(data,"body",6000);
            if(title.Length==0||lead.Length==0||body.Length==0) return Error("Complétez les trois champs.");
            Write(db,"INSERT INTO articles(id,title,lead,body) VALUES($id,$title,$lead,$body)",("id",NewId()),("title",title),("lead",lead),("body",body));
            break;
        default: return Error("Page introuvable.",404);
    }
    return Results.Json(new {ok=true});
});
static bool Price(JsonElement data,string key,out double value) {
    var raw=Text(data,key,25);
    value=0;
    return raw.Length==0||double.TryParse(raw,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out value)&&double.IsFinite(value)&&value>=0&&value<=100000;
}
app.Run();
