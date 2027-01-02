// Shared by the installer and the control panel. The layout follows the "Swiss" style of
// https://github.com/jbl2024/interfaces (MIT, © 2026 Jérôme Blondon), with softened corners.
const base = `
*{box-sizing:border-box}
html{color-scheme:light}
body{margin:0;background:#fff;color:#171717;font:15px/1.45 'Helvetica Neue',Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
h1,h2,h3,p,ol,ul,dl,dd,figure,form,pre{margin:0;padding:0}
ol,ul{list-style:none}
a{color:#171717;text-underline-offset:3px}
a:hover{color:#c52b22}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:2px solid #2055ac;outline-offset:3px}
[hidden]{display:none!important}
.skip-link{position:absolute;top:-100px;left:20px;padding:10px;background:#fff;z-index:2}
.skip-link:focus{top:10px}
.sheet{max-width:1400px;min-height:min(100dvh,880px);margin:0 auto;padding:16px 40px 10px;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:12px}
.masthead{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:16px;align-items:center;border-top:7px solid #171717;border-bottom:1px solid #171717;padding:10px 0;line-height:1.32}
.brand{grid-column:span 5;font-size:clamp(38px,4.2vw,60px);font-weight:700;letter-spacing:-.07em;line-height:.88;display:flex;align-items:center;gap:13px;text-decoration:none}
.brand:hover{color:#171717}
.brand img{width:44px;height:44px}
.masthead>p{grid-column:span 4;font-weight:600;overflow-wrap:anywhere}
.masthead-end{grid-column:span 3;display:flex;justify-content:flex-end;align-items:center;gap:20px;font-size:14px}
.cloudflare-badge{display:block;width:127px;height:auto;border-radius:5px}
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:14px;min-height:0;height:100%}
.tile{border:1px solid #ccc;border-radius:8px;padding:14px 20px;min-width:0;display:flex;flex-direction:column;gap:10px;background:#fff}
.tile-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.span-3{grid-column:span 3}.span-4{grid-column:span 4}.span-5{grid-column:span 5}.span-7{grid-column:span 7}.span-8{grid-column:span 8}
h2{font-size:21px;font-weight:700;line-height:1.16;letter-spacing:-.035em}
.index{font-size:12px;font-weight:700}
.muted{color:#595959}
.small{font-size:13px;line-height:1.4}
.big{font-size:clamp(38px,4.5vw,66px);font-weight:700;letter-spacing:-.06em;line-height:.98}
.lead{font-size:18px;line-height:1.45;max-width:31em}
.button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:44px;padding:9px 18px;border:1px solid #171717;border-radius:6px;background:#171717;color:#fff;font-weight:600;text-decoration:none}
.button:hover{background:#414141;color:#fff}
.button.line{background:#fff;color:#171717}
.button.line:hover{background:#e5e5e5;color:#171717}
.button.main{background:#c52b22;border-color:#c52b22;min-height:52px;padding:12px 24px;font-size:17px}
.button.main:hover{background:#a3211a}
.mini{min-height:32px;padding:4px 11px;border:1px solid #ccc;border-radius:5px;background:#fff;color:#171717;font-size:13px;font-weight:600;white-space:nowrap}
.mini:hover{background:#e5e5e5}
.field{width:100%;min-height:44px;border:1px solid #767676;border-radius:6px;padding:9px 12px;background:#fff}
textarea.field{display:block;resize:vertical;font:inherit}
.field[readonly]{background:#f4f4f4;font-size:13px}
label{font-weight:600}
.inline{display:flex;gap:8px}
.inline>.field{flex:1;min-width:0}
.stack{display:grid;gap:7px}
.lines>*{border-top:1px solid #ccc;padding:8px 0}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#171717;flex:none}
.dot.off{background:#fff;border:2px solid #595959}
.dot.now{background:#c52b22}
.dot.later{background:#ccc}
.steps>li{display:grid;grid-template-columns:34px minmax(0,1fr);align-items:baseline;border-top:1px solid #ccc;padding:9px 0}
.steps b{font-size:26px;letter-spacing:-.05em;line-height:1}
.yours{border-top:5px solid #f6821f}
.seal{display:flex;align-items:center;gap:16px;margin-top:auto}
.stack>p>.button{margin-top:6px}
.footer{border-top:1px solid #ccc;padding-top:9px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 20px;font-size:12px;color:#595959}
.footer a{color:#595959}
@media(max-width:900px){
.sheet{padding:14px 16px;min-height:100dvh}
.grid{height:auto;grid-template-rows:none!important}
.grid>*,.masthead>*{grid-column:1/-1!important}
.masthead{row-gap:12px}
.masthead-end{justify-content:space-between}
.mini{min-height:44px}
}
@media(min-width:1500px) and (min-height:860px){.tile{font-size:16px}.tile .small{font-size:15px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;
// Last, so they win: laptops with a short browser window still see everything at once.
const short = `
@media(min-width:901px) and (max-height:820px){
.big{font-size:clamp(38px,4vw,58px)}
.lines>*{padding:6px 0}
.steps>li{padding:7px 0}
.hero{padding:16px 26px 18px;gap:11px}
.sites.many .mini{min-height:28px;padding:2px 9px}
}
@media(min-width:901px) and (max-height:740px){
.sheet{padding:8px 28px 4px;gap:7px}
.masthead{padding:6px 0}
.brand{font-size:42px}
.brand img{width:36px;height:36px}
.cloudflare-badge{width:104px}
.grid{gap:9px}
.tile{padding:9px 16px;font-size:14px;gap:7px}
h2{font-size:18px}
.big{font-size:42px}
.lead{font-size:16px}
.button,.field{min-height:36px;padding:5px 12px}
.button.main{min-height:46px;padding:9px 20px}
.mini{min-height:27px;padding:2px 10px}
.lines>*{padding:4px 0;line-height:1.25}
.steps>li{padding:4px 0}
.steps b{font-size:21px}
.footer{padding-top:5px}
.hero{padding:10px 22px 12px}
.online{font-size:84px}
.sites>li,.sites.many>li{padding:2px 0}
.sites.many .mini{min-height:26px}
.notice strong{font-size:34px}
}
`;
export const installerStyle =
  base +
  `
.front{grid-template-rows:minmax(0,1.35fr) auto}
.hero{padding:22px 28px 24px;gap:14px;justify-content:space-between}
.hero-action{display:flex;align-items:center;gap:12px 20px;flex-wrap:wrap}
.hero-action>p{flex:1 1 240px}
.hero-action .stack{flex:1 1 240px;max-width:380px}
.picture{position:relative;min-height:240px;border-radius:8px;overflow:hidden;background:#142039}
.picture img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.jobs{max-width:560px}
.jobs>li{display:flex;align-items:center;gap:12px}
.jobs>li>span:nth-child(2){flex:1;font-weight:600}
.facts{display:grid;gap:9px}
.facts dt{font-weight:600}
` +
  short;
export const ownerStyle =
  base +
  `
.panel-grid{grid-template-rows:minmax(0,1.2fr) minmax(0,1fr)}
.websites{flex:1;min-height:0;display:flex;flex-wrap:wrap;gap:14px 26px}
.count{width:176px;display:flex;flex-direction:column;justify-content:space-between;gap:12px}
.online{font-size:clamp(86px,9vw,132px);font-weight:700;letter-spacing:-.075em;line-height:.86;margin-left:-5px}
.online+p{font-size:20px;font-weight:500;letter-spacing:-.035em;margin-top:10px}
.places{display:flex;justify-content:space-between;font-size:13px}
progress{appearance:none;display:block;width:100%;height:9px;border:0;border-radius:3px;background:#d9d9d9;overflow:hidden;margin-top:6px}
progress::-webkit-progress-bar{background:#d9d9d9}
progress::-webkit-progress-value{background:#171717}
progress::-moz-progress-bar{background:#171717}
.sites{flex:999 1 440px;min-width:0;columns:2;column-gap:24px}
.sites.many{columns:3;column-gap:18px}
.sites>li{break-inside:avoid;display:flex;align-items:center;gap:8px;border-top:1px solid #ccc;padding:5px 0}
.sites.many>li{padding:3px 0}
.sites.many small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sites>li>div,.row>div{flex:1;min-width:0}
.sites a{display:block;color:#00e;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sites a:hover{color:#c52b22}
.sites small{display:block;font-size:12px;line-height:1.2;color:#595959}
.first{flex:1 1 320px;border-left:1px solid #ccc;padding-left:26px;display:flex;flex-direction:column;justify-content:center;gap:12px}
.first h3{font-size:30px;letter-spacing:-.045em;line-height:1.08}
.quote{border:1px solid #ccc;border-radius:6px;padding:10px 14px;font-weight:600}
.row{display:flex;align-items:center;gap:12px;line-height:1.28}
.row small{display:block;font-size:13px;color:#595959}
.row time,.row>span{font-size:13px;color:#595959;white-space:nowrap}
.file{overflow-wrap:anywhere}
.bottom{margin-top:auto}
.notice{justify-content:space-between}
.notice strong{display:block;font-size:clamp(31px,3.2vw,44px);letter-spacing:-.06em;line-height:1;margin-bottom:8px;overflow-wrap:anywhere}
.notice.now{background:#c52b22;border-color:#c52b22;color:#fff}
.notice.now a{color:#fff}
.notice.now :focus-visible{outline-color:#fff}
.notice .button{width:100%}
.dialog{width:min(620px,calc(100% - 24px));max-height:96dvh;overflow:auto;margin:auto;border:0;border-top:7px solid #171717;border-radius:10px;padding:20px 28px 26px;background:#fff;color:#171717}
.dialog[popover]:popover-open{display:grid;gap:14px}
@media(min-width:901px) and (max-height:740px){
.dialog[id^="site-"]:popover-open{width:min(720px,calc(100% - 24px));gap:7px;padding:12px 20px;font-size:14px;line-height:1.3}
.dialog[id^="site-"] .lines>*{padding:3px 0}
}
.dialog::backdrop{background:#17171799}
.dialog h2{font-size:30px;letter-spacing:-.045em;overflow-wrap:anywhere}
.dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dialog summary{cursor:pointer;font-weight:600}
.dialog details>*+*{margin-top:10px}
.numbered{list-style:decimal;padding-left:20px;display:grid;gap:8px}
.danger{border:2px solid #c52b22;border-radius:8px;padding:12px 16px}
.danger .button{background:#c52b22;border-color:#c52b22}
.warning{border:1px solid #ccc;border-left:5px solid #c52b22;border-radius:8px;padding:12px 16px}
code,pre{font:12px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
pre,code{background:#f4f4f4;border-radius:4px;padding:2px 4px}
pre{padding:12px}
.plain{align-items:stretch}
.plain>.tile{padding:26px 32px 30px;justify-content:center;gap:20px}
.plain form{max-width:460px}
.answers{display:flex;gap:12px;flex-wrap:wrap}
.signout button{border:0;background:none;padding:0;text-decoration:underline;text-underline-offset:3px;font-size:14px}
@media(max-width:900px){.sites,.sites.many{columns:1}.first{border-left:0;padding-left:0}.plain>.tile{padding:20px}.dialog{padding:18px}}
` +
  short;
