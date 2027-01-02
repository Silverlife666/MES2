export function mountModern(container, byId, name) {
  const host = document.createElement('div');
  container.replaceChildren(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{--nav:#102541;--nav2:#142c4d;--blue:#1455ed;--ink:#101f4a;--muted:#586c91;--line:#d5e0f7;--bg:#f3f6fb;--card:#fff;--green:#108344;--green-bg:#e6f6ed;--amber:#9a5200;--amber-bg:#fff0d9}
*{box-sizing:border-box}
html{background:var(--bg)}
:host{margin:0;background:var(--bg);color:var(--ink);font:14px/1.35 "Segoe UI",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.shell{min-height:100vh;display:grid;grid-template-columns:222px minmax(0,1fr)}
.sidebar{position:sticky;top:0;height:100vh;overflow:auto;background:var(--nav);color:#fff;padding:19px 13px 15px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;padding:0 0 0 0;min-height:52px;color:#fff;text-decoration:none}
.brand-logo{width:36px;height:36px;display:grid;place-items:center;flex:none;border-radius:10px;background:#1655e9;font-size:20px;font-weight:800;color:#fff}
.brand-name{font-size:17px;font-weight:800;line-height:1.04;letter-spacing:-.3px}.brand-name small{display:block;color:#a9bad8;font-size:12px;font-weight:500;letter-spacing:0;margin-top:3px}
.brand-description{margin:18px 0 0 0;color:#aabbd9;font-size:12px;line-height:1.4}.version{margin:7px 0 20px;font-size:12px;font-weight:750;color:#fff}
.search{height:35px;border:1px solid #3c5685;border-radius:9px;display:flex;align-items:center;gap:10px;padding:0 12px;color:#afbddb;font-size:12px;background:#112745;margin-bottom:19px}.search svg{width:15px;height:15px}
.nav-section{margin:5px 0 7px 0;padding-left:0;color:#9badcf;font-size:11px;font-weight:800;letter-spacing:.02em}
.nav{display:grid;gap:3px}.nav-item{height:33px;display:flex;align-items:center;gap:10px;padding:0 11px;text-decoration:none;color:#f5f7fc;font-size:13px;border-radius:9px;white-space:nowrap}.nav-item.active{height:33px;background:#1556e9;color:#fff}.nav-item svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;flex:none}.nav-item span{overflow:hidden;text-overflow:ellipsis}
.nav-manage{margin-top:15px}.nav-footer{margin-top:auto;padding:17px 7px 0;color:#f4f6fb;font-size:13px}.nav-footer .dot{display:inline-block;width:7px;height:7px;margin:0 7px 1px 0;background:#24c77a;border-radius:50%}
.workspace{min-width:0}.topbar{height:60px;display:flex;align-items:center;justify-content:space-between;padding:0 29px 0 60px;background:var(--bg)}.crumb{color:#1455ed;font-size:13px;font-weight:800;letter-spacing:.02em}.top-actions{display:flex;align-items:center;gap:12px;color:#101f4a}.action{height:32px;display:flex;align-items:center;justify-content:center;gap:9px;padding:0 13px;border:1px solid var(--line);border-radius:11px;background:white;font-size:13px;font-weight:650;white-space:nowrap}.action.notice{background:#fffaf0;border-color:#e8dfd2}.action svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8}.notice svg{color:#c17700}.avatar{width:28px;height:28px;border-radius:50%;background:#1655ed;color:#fff;display:grid;place-items:center;font-weight:750;font-size:13px}.user{font-size:13px;font-weight:650;margin-left:-4px}.logout{height:32px;background:#1556e9;color:#fff;border:1px solid #1556e9;border-radius:10px;padding:0 17px;font-weight:650;font-size:13px}
.content{padding:0 15px 25px 60px}.dashboard{width:100%;max-width:1650px}.intro{position:relative;min-height:95px;padding-top:1px}.intro h1{font-size:36px;line-height:1.1;margin:11px 0 9px;font-weight:800;letter-spacing:-1.3px;color:var(--ink)}.intro p{font-size:15px;color:var(--muted);margin:0}.environment{position:absolute;right:0;top:22px;display:flex;align-items:center;gap:8px;padding:8px 15px;border:1px solid #cfe8dc;border-radius:10px;background:var(--green-bg);color:#08743b;font-size:13px;font-weight:650;white-space:nowrap}.environment i{width:7px;height:7px;background:#17b56b;border-radius:50%}
.hero-grid{display:grid;grid-template-columns:.735fr 1fr;gap:18px;align-items:stretch}.panel{background:var(--card);border:1px solid var(--line);border-radius:11px;box-shadow:0 2px 6px rgba(20,49,92,.07)}.hero{height:268px;padding:18px 20px 14px}.eyebrow{font-size:12px;color:#596b8d;font-weight:800}.hero h2{margin:7px 0 3px;font-size:26px;line-height:1.15;letter-spacing:-.5px}.hero .desc{font-size:13px;color:var(--muted);margin:0}.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin:22px 7px 0}.metric{min-width:0}.metric strong{display:block;font-size:34px;line-height:1;font-weight:800;letter-spacing:-.8px}.metric span{display:block;margin-top:5px;color:var(--muted);font-size:13px;white-space:nowrap}.spark{width:100%;height:56px;margin-top:4px;display:block;overflow:visible}.wipbar{height:8px;margin:15px 7px 0;border-radius:9px;background:#87a9f3;overflow:hidden}.wipbar span{display:block;width:18.9%;height:100%;background:#1556ed;border-radius:9px}.wipcaption{font-size:13px;color:var(--muted);margin:10px 7px 0}
.stages{padding:18px 18px 14px}.stage-list{display:grid;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr) 42px minmax(0,1fr);align-items:center;gap:0;margin-top:14px}.stage-card{height:156px;border:1px solid var(--line);border-radius:11px;background:#fff;box-shadow:0 2px 6px rgba(20,49,92,.08);position:relative;display:grid;grid-template-rows:90px 1fr;align-items:center;justify-items:center;padding:8px 10px 10px}.stage-card img{width:82px;height:82px;object-fit:contain}.stage-card:nth-of-type(3) img{width:73px;height:73px}.stage-text{width:100%;display:flex;align-items:center;gap:9px;justify-content:center;white-space:nowrap}.stage-no{height:31px;min-width:42px;padding:0 7px;border-radius:9px;background:#1556ed;color:#fff;display:grid;place-items:center;font-size:15px;font-weight:750;box-shadow:0 1px 2px #a7bce9}.stage-text strong{font-size:17px;line-height:1.1}.stage-text small{display:block;font-size:13px;color:var(--muted);margin-top:5px}.stage-arrow{display:grid;place-items:center;color:#1556ed;font-size:22px}
.section{margin-top:20px}.section h2{font-size:20px;line-height:1.2;margin:0 0 4px;letter-spacing:-.25px}.section p.sub{margin:0 0 12px;color:var(--muted);font-size:13px}.plan-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.plan-card{height:120px;padding:12px 13px;display:grid;grid-template-columns:58px minmax(0,1fr) 22px;gap:10px;align-items:start;position:relative;overflow:hidden}.icon-tile{width:54px;height:54px;display:grid;place-items:center;border-radius:12px;background:#e2eaff}.icon-tile.lilac{background:#eee5ff}.icon-tile img{width:39px;height:39px;object-fit:contain}.plan-:host{min-width:0}.plan-body h3,.work-card h3,.doc-card h3,.tool-card h3{font-size:16px;margin:1px 0 4px;line-height:1.1}.plan-body p,.work-card p,.doc-card p,.tool-card p{font-size:13px;color:var(--muted);line-height:1.28;margin:0;max-width:205px}.go{font-size:21px;color:#1556ed;text-align:right;line-height:1}.due{position:absolute;left:15px;bottom:11px;border-radius:10px;background:var(--amber-bg);padding:7px 13px;color:var(--amber);font-size:13px;font-weight:700;white-space:nowrap}.mini-chart{position:absolute;width:162px;height:53px;right:13px;bottom:10px}.mini-week{position:absolute;right:18px;bottom:13px;display:flex;align-items:end;gap:6px;height:42px}.mini-week span{width:18px;border-radius:3px;background:#6c96f4}.mini-week span:nth-child(1),.mini-week span:nth-child(4){height:13px}.mini-week span:nth-child(2),.mini-week span:nth-child(5){height:22px}.mini-week span:nth-child(3){height:28px}.mini-week span:nth-child(6),.mini-week span:nth-child(7){height:16px;background:#9c7af2}.week-label{position:absolute;right:31px;bottom:61px;color:#5a6c91;font-size:11px;letter-spacing:8px;white-space:nowrap}
.work-grid{display:grid;grid-template-columns:.735fr 1fr;gap:18px}.work-card{height:68px;padding:10px 13px;display:grid;grid-template-columns:58px 1fr 25px;align-items:center;gap:10px}.work-card .icon-tile{width:54px;height:48px}.work-card p{max-width:none}.work-card .go{font-size:21px}
.docs-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:15px}.doc-card{height:76px;padding:9px 12px;display:grid;grid-template-columns:58px minmax(0,1fr) 15px;align-items:center;gap:10px}.doc-card .icon-tile{width:54px;height:54px}.doc-card .icon-tile img{width:39px;height:39px}.doc-card h3{font-size:15px;margin-bottom:5px}.doc-card p{font-size:13px;max-width:none}.doc-card .go{font-size:20px}
.bottom-grid{display:grid;grid-template-columns:.88fr 1.12fr;gap:28px;margin-top:19px}.bottom-grid .section{margin-top:0}.tools-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px}.tool-card{height:78px;padding:10px 13px;display:grid;grid-template-columns:58px 1fr 20px;align-items:center;gap:10px}.tool-card .icon-tile{width:54px;height:56px;background:#fff8ec}.tool-card:nth-child(2) .icon-tile{background:#e8f0ff}.tool-card p{max-width:none}.request-card{height:78px;padding:10px 13px;display:grid;grid-template-columns:58px minmax(170px,1fr) minmax(110px,1.7fr) 20px;align-items:center;gap:10px}.request-card .icon-tile{width:54px;height:56px;background:#e9e2ff}.request-card p{max-width:190px}.request-spark{width:100%;height:45px}.footnote{margin-top:27px;color:#596c8e;font-size:13px}
@media(max-width:1250px){.content{padding-left:34px}.topbar{padding-left:34px}.hero-grid,.work-grid{grid-template-columns:1fr 1.25fr}.docs-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.doc-card:nth-child(n+4){display:none}.stage-list{grid-template-columns:minmax(0,1fr) 25px minmax(0,1fr) 25px minmax(0,1fr)}.stage-text{gap:5px}.stage-no{min-width:34px}.stage-text strong{font-size:15px}}
@media(max-width:850px){.shell{grid-template-columns:72px minmax(0,1fr)}.sidebar{padding:14px 8px}.brand{justify-content:center}.brand-name,.brand-description,.version,.search,.nav-section,.nav-item span,.nav-footer{display:none}.nav{margin-top:18px}.nav-item{justify-content:center;padding:0;height:39px}.nav-item svg{width:19px;height:19px}.nav-manage{margin-top:10px}.topbar{padding:0 16px}.top-actions{gap:7px}.action{padding:0 8px}.user{display:none}.content{padding:0 16px 25px}.dashboard{max-width:none}.intro{min-height:115px}.intro h1{font-size:30px;margin-top:8px}.environment{top:0;right:0}.hero-grid{grid-template-columns:1fr}.hero{height:auto;min-height:255px}.stages{min-height:255px}.plan-grid{grid-template-columns:1fr 1fr}.bottom-grid{grid-template-columns:1fr}.work-grid{grid-template-columns:1fr 1fr}.docs-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.doc-card:nth-child(n){display:grid}.stage-card{padding:8px 4px}.stage-text{flex-direction:column;gap:4px}.stage-card{height:165px;grid-template-rows:90px 1fr}.stage-text small{font-size:11px;text-align:center}.stage-list{grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr) 18px minmax(0,1fr)}}
@media(max-width:560px){.shell{grid-template-columns:1fr}.sidebar{display:none}.topbar{height:54px;padding:0 12px}.crumb{font-size:11px}.top-actions{gap:5px}.action{height:30px;font-size:11px}.action.notice{max-width:135px;overflow:hidden}.action.push{width:34px;padding:0;font-size:0}.action.push svg{width:16px}.avatar{width:25px;height:25px}.logout{height:30px;padding:0 10px;font-size:11px}.content{padding:8px 12px 20px}.intro{min-height:110px;padding-top:4px}.intro h1{margin-top:8px;font-size:28px}.intro p{font-size:13px;max-width:75%}.environment{top:0;padding:6px 9px;font-size:10px}.hero{padding:15px 13px}.hero h2{font-size:23px}.hero .desc{font-size:12px}.metrics{gap:9px;margin:19px 0 0}.metric strong{font-size:27px}.metric span{font-size:10px;white-space:normal;min-height:27px}.spark{height:43px}.wipbar{margin-top:10px}.wipcaption{font-size:11px}.stages{padding:15px 10px}.stage-list{grid-template-columns:minmax(0,1fr) 14px minmax(0,1fr) 14px minmax(0,1fr)}.stage-card{height:144px;grid-template-rows:78px 1fr;padding:5px 2px}.stage-card img{width:67px;height:67px}.stage-card:nth-of-type(3) img{width:60px;height:60px}.stage-text{gap:3px}.stage-no{height:25px;min-width:30px;font-size:12px}.stage-text strong{font-size:12px}.stage-text small{font-size:9px;margin-top:2px}.stage-arrow{font-size:16px}.section{margin-top:17px}.section h2{font-size:18px}.section p.sub{font-size:12px}.plan-grid,.work-grid,.docs-grid,.tools-grid{grid-template-columns:1fr}.plan-card{height:105px}.plan-body h3,.work-card h3,.doc-card h3,.tool-card h3{font-size:15px}.work-card{height:65px}.doc-card{height:72px}.bottom-grid{gap:17px}.request-card{height:auto;min-height:78px;grid-template-columns:52px minmax(100px,1fr) 15px}.request-card .request-spark{display:none}.footnote{font-size:11px;margin-top:20px}}
@media(max-width:1250px){.request-card{height:auto;min-height:110px;padding:12px 13px;grid-template-columns:54px minmax(0,1fr) 20px;grid-template-rows:auto 30px}.request-card>div:nth-child(2){min-width:0}.request-card p{max-width:none}.request-card .request-spark{grid-column:2/4;grid-row:2;width:100%;height:30px;min-width:0;align-self:center}}
.request-card p{max-width:none}
@media(min-width:1251px){.request-card{display:flex;align-items:center;height:auto;min-height:78px;gap:10px}.request-card>.icon-tile{flex:0 0 54px}.request-card>div:nth-child(2){flex:0 1 270px;min-width:190px}.request-card .request-spark{flex:1 1 180px;width:auto;min-width:120px;height:45px;align-self:center}.request-card>.go{flex:0 0 20px}}
.metrics{margin-top:8px}.spark{margin-top:0}.wipbar{margin-top:11px}.stage-list{margin-top:7px}.stage-card:nth-of-type(3) img{width:82px;height:82px}.stage-card:last-child img{width:73px;height:73px}@media(max-width:560px){.metrics{margin-top:19px}.spark{margin-top:4px}.wipbar{margin-top:10px}.stage-list{margin-top:14px}.stage-card:nth-of-type(3) img{width:67px;height:67px}.stage-card:last-child img{width:60px;height:60px}.request-card{min-height:88px;grid-template-columns:52px minmax(0,1fr) 15px;grid-template-rows:auto}.request-card .request-spark{display:none}}
.hero-grid{grid-template-columns:minmax(0,1.3fr) minmax(0,1.5fr) minmax(0,.95fr)}
.today-card{height:268px;padding:15px 14px;display:flex;flex-direction:column;min-width:0}.today-head{display:flex;align-items:center;justify-content:space-between;gap:7px}.today-head .eyebrow{font-size:10px;letter-spacing:.04em}.today-head time{font-size:10px;color:var(--muted);white-space:nowrap}.today-card h2{font-size:18px;margin:6px 0 4px;line-height:1.15;letter-spacing:-.25px}.today-card .today-desc{font-size:11px;line-height:1.35;color:var(--muted);margin:0}.review-list{display:grid;gap:7px;margin-top:12px}.review-row{min-height:48px;padding:7px 8px;background:#f0f4f9;border-radius:8px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:7px}.review-copy{min-width:0}.review-copy strong{display:block;font-size:11px;line-height:1.2}.review-copy small{display:block;margin-top:4px;color:var(--muted);font-size:10px;line-height:1.2}.review-link{border:0;border-radius:6px;padding:6px 7px;background:#fff0d0;color:#9a5200;font:700 9px/1.1 "Segoe UI",Arial,sans-serif;white-space:nowrap}.today-footer{margin-top:auto;border-top:1px solid #dfe7f3;padding-top:9px;color:#1b3d6c;font-size:10px;font-weight:700;white-space:nowrap}.today-footer span{color:#315d9d;font-size:13px;margin-left:4px}
@media(max-width:1250px){.hero-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.today-card{grid-column:1/-1}.today-card .review-list{grid-template-columns:1fr 1fr}.today-card .review-row{min-height:54px}}
@media(max-width:850px){.hero-grid{grid-template-columns:1fr}.today-card{grid-column:auto}.today-card .review-list{grid-template-columns:1fr}}
@media(max-width:560px){.today-card{height:auto;min-height:250px;padding:14px}.today-card h2{font-size:19px}.review-list{margin-top:11px}.review-row{min-height:52px}.review-link{font-size:9px}.today-footer{padding-top:8px}}
.bottom-grid{grid-template-columns:1fr 1fr;gap:20px;align-items:stretch}.bottom-grid>.section{min-width:0}.week-label,.mini-week{display:none}.mini-calendar{position:absolute;right:14px;bottom:10px;width:154px;height:53px;display:grid;grid-template-rows:14px 1fr;gap:4px}.week-days,.week-bars{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;align-items:end}.week-days span{text-align:center;color:var(--muted);font-size:10px;line-height:14px}.week-bars span{display:block;width:100%;height:13px;border-radius:4px;background:#6c96f4}.week-bars span:nth-child(2){height:21px}.week-bars span:nth-child(3){height:28px}.week-bars span:nth-child(4){height:15px}.week-bars span:nth-child(5){height:23px}.week-bars span:nth-child(n+6){height:16px;background:#9c7af2}
@media(max-width:1250px){.plan-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.mini-calendar{width:128px}.due{font-size:11px;padding:6px 9px}}
@media(max-width:850px){.bottom-grid{grid-template-columns:1fr}}
@media(max-width:560px){.bottom-grid{grid-template-columns:1fr;gap:17px}.mini-calendar{width:140px}.due{font-size:12px;padding:6px 9px}}
.stage-text strong{font-size:13px}.stage-no{min-width:36px}@media(max-width:850px){.stage-text strong{font-size:12px}.stage-no{min-width:30px}}
.today-card.expanded{height:auto;min-height:268px}.key-modules{display:none;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}.today-card.expanded .key-modules{display:grid}.key-module{padding:7px 8px;background:#f0f4f9;border-radius:7px;font-size:10px;line-height:1.25;color:#1b3d6c}.key-module strong{display:block;font-size:10px}.key-module small{display:block;margin-top:3px;color:var(--muted);font-size:9px}.today-card.expanded .today-footer{margin-top:10px}.stage-text{white-space:normal}.stage-text strong{display:block;max-width:118px;font-size:16px;line-height:1.12}.skin-switch{display:flex;align-items:center;padding:3px;border:1px solid var(--line);border-radius:10px;background:#fff;gap:2px}.skin-choice{height:25px;padding:0 9px;border:0;border-radius:7px;background:transparent;color:var(--muted);font:650 11px/1 "Segoe UI",Arial,sans-serif;cursor:pointer}.skin-choice[aria-pressed="true"]{background:#e8efff;color:#1247b9}.skin-choice:focus-visible{outline:2px solid #1556ed;outline-offset:2px}
@media(max-width:560px){.top-actions{gap:4px}.skin-switch{padding:2px;border-radius:8px}.skin-choice{height:24px;padding:0 6px;font-size:10px}.action.notice{padding:0 7px}}.stage-card{padding:9px 10px 14px;grid-template-rows:88px minmax(0,1fr)}
.stage-text{width:calc(100% - 8px);display:grid;grid-template-columns:34px minmax(0,1fr);justify-content:stretch;align-items:center;gap:8px;white-space:normal;text-align:left}
.stage-no{width:34px;min-width:34px;height:30px;padding:0 5px;border-radius:9px;font-size:13px}
.stage-text>div{min-width:0}
.stage-text strong{display:block;max-width:none;font-size:13px;line-height:1.13}
.stage-text small{display:block;margin-top:5px;font-size:11px;line-height:1.15;white-space:nowrap}
@media(max-width:850px){.stage-text{grid-template-columns:30px minmax(0,1fr);gap:6px}.stage-no{width:30px;min-width:30px;font-size:12px}.stage-text strong{font-size:12px}.stage-text small{font-size:10px}}
@media(max-width:560px){.stage-text{width:100%;grid-template-columns:27px minmax(0,1fr);gap:5px}.stage-no{width:27px;min-width:27px;height:27px;font-size:11px}.stage-text strong{font-size:11px}.stage-text small{font-size:9px;margin-top:4px}}.dashboard-review {
  margin: 0;
  padding: 14px 0 13px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #173b63;
  box-shadow: none;
}

.dashboard-review-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 0;
  margin-bottom: 11px;
  cursor: default;
}

.dashboard-review-head::after {
  content: none;
}

.dashboard-review-heading {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.dashboard-review-kicker {
  display: block;
  margin: 0 0 3px;
  color: #35659e;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.11em;
}

.dashboard-review-title {
  margin: 0;
  color: #142b47;
  font-size: 16px;
  line-height: 1.2;
}

.dashboard-review-refresh {
  flex: none;
  color: #52677f;
  font-size: 10px;
}

.dashboard-review-urgent {
  display: grid;
  gap: 7px;
}

.dashboard-review-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 8px;
  align-items: center;
  min-height: 38px;
  margin: 0;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #f0f4f8;
  color: #173b63;
  text-decoration: none;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.dashboard-review-row:hover {
  border-color: #c7d7eb;
  background: #e9f0f7;
}

.dashboard-review-row:focus-visible {
  outline: 2px solid #2f6db5;
  outline-offset: 2px;
}

.dashboard-review-name {
  font-size: 11px;
  font-weight: 750;
}

.dashboard-review-detail {
  grid-column: 1;
  grid-row: 2;
  min-width: 0;
  color: #52677f;
  font-size: 10px;
  line-height: 1.35;
}

.dashboard-review-badge,
.dashboard-review-open {
  grid-column: 2;
  grid-row: 1 / 3;
  justify-self: end;
  padding: 5px 7px;
  border-radius: 6px;
  background: #e5edf7;
  color: #244b78;
  font-size: 9px;
  font-weight: 750;
  white-space: nowrap;
}

.dashboard-review-open,
.dashboard-review-row.action .dashboard-review-badge {
  background: #fff0cf;
  color: #815500;
}

.dashboard-review-row.unknown .dashboard-review-badge {
  background: #edf0f4;
  color: #536273;
}

.dashboard-review-row.clear .dashboard-review-badge {
  background: #e5f4ed;
  color: #176343;
}

.dashboard-review-empty {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px;
  border-radius: 7px;
  background: #eaf5ef;
  color: #176343;
  font-size: 11px;
}

.dashboard-review-clear-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 25px;
  height: 25px;
  border-radius: 50%;
  background: #d7eee1;
  font-weight: 800;
}

.dashboard-review-empty strong,
.dashboard-review-empty small {
  display: block;
}

.dashboard-review-empty small {
  margin-top: 3px;
  color: #52677f;
  font-size: 9px;
}

.dashboard-review-loading {
  padding: 11px;
  border-radius: 7px;
  background: #f0f4f8;
  color: #60758d;
  font-size: 11px;
}

.dashboard-review-all {
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px solid #e3eaf2;
}

.dashboard-review-all > summary,
.dashboard-review-more > summary {
  display: flex;
  align-items: center;
  min-height: 34px;
  cursor: pointer;
  color: #244b78;
  font-size: 10px;
  font-weight: 750;
  list-style: none;
}

.dashboard-review-all > summary::-webkit-details-marker,
.dashboard-review-more > summary::-webkit-details-marker {
  display: none;
}

.dashboard-review-all > summary::after,
.dashboard-review-more > summary::after {
  content: '⌄';
  margin-left: 7px;
  color: #52749a;
  font-size: 15px;
  transition: transform 0.15s ease;
}

.dashboard-review-all[open] > summary::after,
.dashboard-review-more[open] > summary::after {
  transform: rotate(180deg);
}

.dashboard-review-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  margin-top: 4px;
}

.dashboard-review-more {
  grid-column: 1 / -1;
  padding-left: 7px;
  border-left: 2px solid #d6e2ef;
}

.dashboard-review-more .dashboard-review-row {
  margin-top: 5px;
}


a{color:inherit;text-decoration:none}
[hidden]{display:none!important}
.dashboard{width:100%;margin:auto}
.today-card .dashboard-review{padding:0;background:none;border:0;box-shadow:none}
.dashboard-review-list{grid-template-columns:1fr}
.wipbar span{width:0}
.stage-card:hover,a.panel:hover{border-color:#86aafd}
@media(max-width:700px){.hero-grid,.plan-grid,.work-grid,.docs-grid,.bottom-grid,.tools-grid,.stage-list{display:grid;grid-template-columns:1fr}.stage-arrow{display:none}.hero,.today-card,.plan-card,.stage-card,.request-card{height:auto;min-width:0}.metric span{white-space:normal}.intro .environment{position:static}.metrics{gap:4px}.metric strong{font-size:20px}.dashboard{padding:0}.request-card svg,.plan-card svg{display:none}}

.today-card,.hero,.work-card,.doc-card,.tool-card{height:auto}
.today-card{overflow:visible}
.hero{min-height:268px}
.doc-card{min-height:76px}
.tool-card{min-height:78px}
@media(min-width:851px) and (max-width:1700px){
.hero-grid{grid-template-columns:1fr 1.15fr}
.today-card{grid-column:1/-1;min-height:auto}
.docs-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.stage-list{grid-template-columns:1fr 20px 1fr 20px 1fr}
.bottom-grid{grid-template-columns:1fr}
.plan-card .week,.plan-card svg{display:none}
}
@media(max-width:1210px){.hero-grid,.plan-grid,.work-grid{grid-template-columns:1fr}.stage-list{gap:0}.docs-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.docs-grid{grid-template-columns:1fr}.stage-text{max-width:135px}.stage-arrow{display:none}.hero{min-height:auto}.metrics{margin-inline:0}.metric{min-width:0}}
</style><div class="dashboard">
<section class="intro"><h1></h1><p>Wybierz obszar pracy lub sprawdź bieżący przepływ produkcji.</p><div class="environment"><i></i>Środowisko firmowe</div></section>
<section class="hero-grid">
<article class="panel hero"><div class="eyebrow">PODSUMOWANIE PRODUKCJI</div><h2>Przepływ zleceń</h2><p class="desc">Liczba otwartych zleceń i półproduktów oczekujących na kolejny etap.</p><div class="metrics" data-home-live="">
<div class="metric"><strong data-flow-open="">—</strong><span>otwartych zleceń</span><svg aria-hidden="true" class="spark" preserveAspectRatio="none" title="Grafika poglądowa" viewBox="0 0 180 56"><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0v55H0z" fill="#dfe8ff"></path><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0" fill="none" stroke="#1556ed" stroke-width="2.5"></path></svg></div>
<div class="metric"><strong data-flow-packed="">—</strong><span>Suma spakowane</span><svg aria-hidden="true" class="spark" preserveAspectRatio="none" title="Grafika poglądowa" viewBox="0 0 180 56"><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0v55H0z" fill="#dfe8ff"></path><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0" fill="none" stroke="#1556ed" stroke-width="2.5"></path></svg></div>
<div class="metric"><strong data-flow-glue="">—</strong><span>Oczekuje na klejenie</span><svg aria-hidden="true" class="spark" preserveAspectRatio="none" title="Grafika poglądowa" viewBox="0 0 180 56"><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0v55H0z" fill="#dfe8ff"></path><path d="M0 49 20 38 41 42 61 29 82 34 103 20 123 26 144 11 164 18 180 0" fill="none" stroke="#1556ed" stroke-width="2.5"></path></svg></div>
</div><div class="wipbar"><span data-wip-packing-bar=""></span></div><div class="wipcaption">Udział WIP: pakowanie <span data-wip-packing-percent="">—</span> · klejenie <span data-wip-glue-percent="">—</span></div><div data-home-error="" hidden=""></div></article>
<article class="panel hero stages"><div class="eyebrow">ETAPY PRODUKCJI</div><h2>Od bobiny do gotowego produktu</h2><p class="desc">Przejdź bezpośrednio do wybranego etapu procesu.</p><div class="stage-list">
<a class="stage-card" href="#/modul/bobina"><img alt="Bobina" src="./icons/modern/bobina.png"/><div class="stage-text"><span class="stage-no">01</span><div><strong>Proces<br/>nawijania</strong><small><span data-stage-flow-open="">—</span> zleceń</small></div></div></a><div class="stage-arrow">›</div>
<a class="stage-card" href="#/modul/pakowanie"><img alt="Pakowanie" src="./icons/modern/pakowanie.png"/><div class="stage-text"><span class="stage-no">02</span><div><strong>Proces<br/>pakowania</strong><small><span data-stage-flow-packing="">—</span> szt.</small></div></div></a><div class="stage-arrow">›</div>
<a class="stage-card" href="#/modul/klejenie"><img alt="Proces klejenia na hali" src="./icons/modern/klejenie.png"/><div class="stage-text"><span class="stage-no">03</span><div><strong>Proces<br/>klejenia</strong><small><span data-stage-flow-glue="">—</span> szt.</small></div></div></a>
</div></article>
<article class="panel today-card" data-dashboard-review=""></article>
</section>
<section class="section"><h2>Planowanie i magazyn</h2><p class="sub">Skróty do planu, zadań biurowych i stanów.</p><div class="plan-grid">
<a class="panel plan-card" href="#/modul/harmonogram"><div class="icon-tile"><img alt="" src="./icons/modern/harmonogram.svg"/></div><div class="plan-body"><h3>Plan produkcji</h3><p>Plan tygodniowy produkcji<br/>i powiadomienia</p></div><div class="go">›</div><div class="due" hidden=""></div><svg aria-hidden="true" class="mini-chart" preserveAspectRatio="none" title="Grafika poglądowa" viewBox="0 0 160 52"><path d="M1 43 23 34 45 37 67 25 89 29 111 18 132 22 149 10 159 3v48H1z" fill="#e2eaff"></path><path d="M1 43 23 34 45 37 67 25 89 29 111 18 132 22 149 10 159 3" fill="none" stroke="#1556ed" stroke-width="2.3"></path></svg></a>
<a class="panel plan-card" href="#/modul/dostawy"><div class="icon-tile lilac"><img alt="" src="./icons/modern/dostawy.svg"/></div><div class="plan-body"><h3>Harmonogram - Biuro</h3><p>Zadania biurowe, dostawy<br/>i terminy</p></div><div class="go">›</div><div class="due" hidden=""></div><div class="mini-calendar"><div class="week-days"><span>P</span><span>W</span><span>Ś</span><span>C</span><span>P</span><span>S</span><span>N</span></div><div class="week-bars"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div></div></a>
<a class="panel plan-card" href="#/modul/magazyn"><div class="icon-tile"><img alt="" src="./icons/modern/magazyn.svg"/></div><div class="plan-body"><h3>Magazyn</h3><p>Wspólne stany towarów i bobin<br/>dla modułów MES</p></div><div class="go">›</div></a>
</div></section>
<section class="section"><h2>Pozostałe obszary pracy</h2><div class="work-grid">
<a class="panel work-card" href="#/modul/karta"><div class="icon-tile"><img alt="" src="./icons/modern/karta.svg"/></div><div><h3>Karta pracy</h3><p>Wszystkie pozostałe prace na hali poza działami Bletek i Rolls</p></div><div class="go">›</div></a>
<a class="panel work-card" href="#/modul/atm"><div class="icon-tile lilac"><img alt="" src="./icons/modern/atm.png"/></div><div><h3>ATM - Cięcie stosów</h3><p>Oddzielny moduł cięcia stosów</p></div><div class="go">›</div></a>
</div></section>
<section class="section"><h2>Dokumenty</h2><div class="docs-grid">
<a class="panel doc-card" href="#/modul/packing-list"><div class="icon-tile"><img alt="" src="./icons/modern/packing-list.svg"/></div><div><h3>Packing List</h3><p>Dokumenty i archiwum wysyłek</p></div><div class="go">›</div></a>
<a class="panel doc-card" href="#/modul/zamowienia"><div class="icon-tile"><img alt="" src="./icons/modern/zamowienia.svg"/></div><div><h3>Zamówienia do drukarni</h3><p>Przygotowywanie zamówień<br/>do drukarni</p></div><div class="go">›</div></a>
<a class="panel doc-card" href="#/modul/tds"><div class="icon-tile"><img alt="" src="./icons/modern/tds.svg"/></div><div><h3>TDS</h3><p>Generator kart technicznych</p></div><div class="go">›</div></a>
<a class="panel doc-card" href="#/modul/ppwr"><div class="icon-tile" style="background:#e1f7e9"><img alt="" src="./icons/modern/ppwr.svg"/></div><div><h3>PPWR</h3><p>Dokumentacja<br/>i deklaracje</p></div><div class="go">›</div></a>
<a class="panel doc-card" href="#/modul/e-order"><div class="icon-tile"><img alt="" src="./icons/modern/e-order.svg"/></div><div><h3>E-Order</h3><p>Elektroniczne potwierdzenia<br/>zamówień</p></div><div class="go">›</div></a>
</div></section>
<div class="bottom-grid">
<section class="section"><h2>Narzędzia</h2><div class="tools-grid">
<a class="panel tool-card" href="#/modul/box-paleta"><div class="icon-tile"><img alt="" src="./icons/modern/box-paleta.svg"/></div><div><h3>Box Paleta</h3><p>Generator kartonów<br/>i układu paletowego</p></div><div class="go">›</div></a>
<a class="panel tool-card" href="#/modul/calc-swm"><div class="icon-tile"><img alt="" src="./icons/modern/calc-swm.png"/></div><div><h3>Calc SWM</h3><p>Kalkulator długości<br/>i inwentaryzacja bobin</p></div><div class="go">›</div></a>
</div></section>
<section class="section"><h2>Planowanie</h2><a class="panel request-card" href="#/modul/zapotrzebowanie"><div class="icon-tile"><img alt="" src="./icons/modern/zapotrzebowanie.svg"/></div><div><h3>Zapotrzebowanie</h3><p>Stany, zamówienia i wyliczanie braków</p></div><svg aria-hidden="true" class="request-spark" preserveAspectRatio="none" title="Grafika poglądowa" viewBox="0 0 220 50"><path d="M1 42 28 34 55 37 82 26 108 31 137 19 163 23 189 10 219 2v48H1z" fill="#e1e9ff"></path><path d="M1 42 28 34 55 37 82 26 108 31 137 19 163 23 189 10 219 2" fill="none" stroke="#1556ed" stroke-width="2.3"></path></svg><div class="go">›</div></a></section>
</div>
<div class="footnote"></div>
</div>`;
  root.querySelector('h1').textContent = name ? 'Dzień dobry, ' + name : 'Dzień dobry';
  root.querySelector('.footnote').textContent = 'Dostępne moduły: ' + byId.size;
  if (byId.has('client-portal')) {
    const link = document.createElement('a');
    link.className = 'panel doc-card';
    link.href = '#/modul/client-portal';
    link.textContent = byId.get('client-portal').name;
    root.querySelector('.doc-card').parentNode.append(link);
  }
  for (const link of root.querySelectorAll('a[href^="#/modul/"]')) {
    if (!byId.has(link.hash.split('/').pop())) link.remove();
  }
  const stages = root.querySelector('.stage-list');
  for (const arrow of stages.querySelectorAll('.stage-arrow')) arrow.remove();
  const cards = [...stages.children];
  for (const card of cards.slice(1)) {
    const arrow = document.createElement('div');
    arrow.className = 'stage-arrow';
    arrow.textContent = '›';
    card.before(arrow);
  }
  if (!cards.length) root.querySelector('.stages').remove();
  if (!cards.length && !byId.has('hala')) root.querySelector('.hero').remove();
  for (const section of root.querySelectorAll('.section'))
    if (!section.querySelector('a')) section.remove();
  return root;
}
