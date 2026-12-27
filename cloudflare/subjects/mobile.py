from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').getenv('CHROME'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':320,'height':600})
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 def handle(r):
  if '/api/' in r.request.url:
   if 'nook-posts' in r.request.url:assert r.request.headers['x-feed-subject']=='2'
   r.fulfill(json={'posts':[{'id':'abc','subject':1}],'canManageSubjects':True})
  else:r.fulfill(body="""<html><head><script>"""+open('client.js').read()+"""</script></head><body><nav class="feed-timeline-tabs">Feed Seguindo Clubes</nav><article class="feed-post"><div class="feed-post-identity"><a aria-label="Abrir publicação" href="/feed?post=abc">Abrir</a></div></article><script>fetch('/api/feed')</script></body></html>""",content_type='text/html')
 t.route('**/*',handle)
 t.goto('https://nooklie.app/feed')
 t.locator('.ns-bar button').click()
 assert t.locator('.ns-option').count()==11
 assert t.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
 with t.expect_request('**/api/feed?assunto=1'):
  t.get_by_role('button',name='Ideias de escrita',exact=True).last.click()
 t.wait_for_load_state()
 t.evaluate("""()=>{document.body.insertAdjacentHTML('beforeend','<dialog class="nook-composer-feed"><textarea class="nook-composer-text"></textarea></dialog>');document.querySelector('.nook-composer-feed').showModal()}""")
 t.locator('.ns-editor').wait_for()
 assert 'Ideias' in t.locator('.ns-editor').inner_text()
 t.locator('.ns-editor').click()
 t.locator('.ns-option').nth(1).click()
 t.evaluate("fetch('/api/nook-posts',{method:'POST',headers:{'x-nookcare-attempt':'ok'}}).then(r=>r.json())")
 t.evaluate("document.querySelector('.nook-composer-feed').close()")
 t.locator('.ns-edit').wait_for()
 with t.expect_request('**/api/feed'):
  t.locator('.ns-clear').click()
 t.wait_for_load_state()
 assert 'assunto' not in t.url
 assert not errors, errors
 t.wait_for_load_state('networkidle')
 b.close()
 print('Mobile OK')
