css=open('css_base.css',encoding='utf8').read()
new=open('css_new.css',encoding='utf8').read()
svg=open('svgdefs.html',encoding='utf8').read()
svg=svg.replace('<!-- 介面 -->','<symbol id="i-skill" viewBox="0 0 24 24"><path d="M12 2l8.7 5v10L12 22l-8.7-5V7z"/><path d="M12 6.5l1.6 3.4 3.7.4-2.8 2.5.8 3.6L12 14.6l-3.3 1.8.8-3.6-2.8-2.5 3.7-.4z" fill="#0b0d12" opacity=".75"/></symbol>\n    <!-- 介面 -->')
body=open('body.html',encoding='utf8').read()
js=open('script.js',encoding='utf8').read()
js+='\n<script id="rules">\n'+open('engine/rules.js',encoding='utf8').read()+'\n</script>\n<script id="bots">\n'+open('engine/bots.js',encoding='utf8').read()+'\n</script>\n<script id="ai">\n'+open('engine/ai.js',encoding='utf8').read()+'\n</script>\n<script id="qacore">\n'+open('engine/qa_core.js',encoding='utf8').read()+'\n</script>\n'+open('driver.js',encoding='utf8').read()+open('qa_ui.js',encoding='utf8').read()
head='<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">\n<title>元素爭霸 v2</title>\n'
open('index-v2.html','w',encoding='utf8').write(head+css+new+'\n</style>\n</head>\n<body>\n'+svg+'\n'+body+'\n'+js+'\n</body>\n</html>\n')

