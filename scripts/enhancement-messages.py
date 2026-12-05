"""Update the new UI strings without touching existing form translations."""
import json
from pathlib import Path

translations = {
 'en': {
  'confirmation': {
   'heading':'Thank you! Your request has been received.',
   'description':"We've received your request and will review the products, availability, pricing and delivery costs. Our team will contact you after the review to discuss your quotation and next steps.",
   'supportMessage':'Need assistance? You can also reach us directly through WhatsApp or phone.',
   'reference':'Your request number','copy':'Copy request number','newRequest':'Submit another request','needHelp':'Need help?'
  },
  'support': {'heading':'Support','whatsapp':'WhatsApp','phone':'Phone','contactWhatsapp':'Contact on WhatsApp','call':'Call support','tagline':'Personal sourcing. Thoughtful delivery.','whatsappMessage':'Hello LOGISTIKA, I have a question about my product request.','whatsappOrder':'Hello LOGISTIKA, I have a question about my product request. Reference: {orderId}.'}
 },
 'fa': {
  'confirmation': {
   'heading':'ممنون! درخواست شما با موفقیت ثبت شد.',
   'description':'درخواست شما دریافت شد. ما محصولات موردنظر، موجودی، قیمت و هزینه حمل‌ونقل را بررسی می‌کنیم و پس از بررسی برای اعلام قیمت و هماهنگی مراحل بعدی با شما تماس می‌گیریم.',
   'supportMessage':'اگر سؤال یا درخواستی دارید، می‌توانید از طریق واتساپ یا تماس تلفنی با پشتیبانی در ارتباط باشید.',
   'reference':'شماره پیگیری درخواست','copy':'کپی شماره پیگیری','newRequest':'ثبت درخواست جدید','needHelp':'به راهنمایی نیاز دارید؟'
  },
  'support': {'heading':'پشتیبانی','whatsapp':'واتساپ','phone':'تماس تلفنی','contactWhatsapp':'ارتباط در واتساپ','call':'تماس با پشتیبانی','tagline':'تأمین اختصاصی کالا. ارسال با دقت.','whatsappMessage':'سلام LOGISTIKA، درباره درخواست کالای خود سؤالی دارم.','whatsappOrder':'سلام LOGISTIKA، درباره درخواست کالای خود سؤالی دارم. شماره پیگیری: {orderId}.'}
 },
 'ru': {
  'confirmation': {
   'heading':'Спасибо! Ваш запрос получен.',
   'description':'Мы получили ваш запрос и проверим товары, их наличие, цены и стоимость доставки. После рассмотрения наша команда свяжется с вами, чтобы обсудить предложение и дальнейшие шаги.',
   'supportMessage':'Нужна помощь? Вы также можете связаться с нами напрямую через WhatsApp или по телефону.',
   'reference':'Номер вашего запроса','copy':'Копировать номер запроса','newRequest':'Отправить новый запрос','needHelp':'Нужна помощь?'
  },
  'support': {'heading':'Поддержка','whatsapp':'WhatsApp','phone':'Телефон','contactWhatsapp':'Написать в WhatsApp','call':'Позвонить в поддержку','tagline':'Индивидуальный поиск товаров. Продуманная доставка.','whatsappMessage':'Здравствуйте, LOGISTIKA! У меня вопрос по моему запросу на товары.','whatsappOrder':'Здравствуйте, LOGISTIKA! У меня вопрос по моему запросу на товары. Номер: {orderId}.'}
 },
 'hy': {
  'confirmation': {
   'heading':'Շնորհակալություն։ Ձեր հարցումն ընդունված է։',
   'description':'Մենք ստացել ենք ձեր հարցումը և կուսումնասիրենք ապրանքները, դրանց առկայությունը, գները և առաքման ծախսերը։ Ուսումնասիրությունից հետո մեր թիմը կկապվի ձեզ հետ՝ գնառաջարկը և հետագա քայլերը քննարկելու համար։',
   'supportMessage':'Օգնությա՞ն կարիք ունեք։ Կարող եք նաև անմիջապես կապվել մեզ հետ WhatsApp-ով կամ հեռախոսով։',
   'reference':'Ձեր հարցման համարը','copy':'Պատճենել հարցման համարը','newRequest':'Ուղարկել նոր հարցում','needHelp':'Օգնությա՞ն կարիք ունեք։'
  },
  'support': {'heading':'Աջակցություն','whatsapp':'WhatsApp','phone':'Հեռախոս','contactWhatsapp':'Գրել WhatsApp-ով','call':'Զանգահարել աջակցությանը','tagline':'Անհատական ապրանքների որոնում։ Հոգատար առաքում։','whatsappMessage':'Բարև, LOGISTIKA։ Հարց ունեմ իմ ապրանքի հարցման վերաբերյալ։','whatsappOrder':'Բարև, LOGISTIKA։ Հարց ունեմ իմ ապրանքի հարցման վերաբերյալ։ Հարցման համար՝ {orderId}։'}
 }
}
for locale, additions in translations.items():
 path=Path(f'src/messages/{locale}.json')
 data=json.loads(path.read_text(encoding='utf-8'))
 data.update(additions)
 data['retry']={'en':'Retry same request','fa':'تلاش مجدد با همین درخواست','ru':'Повторить этот запрос','hy':'Կրկնել նույն հարցումը'}[locale]
 data['replaceImage']={'en':'Replace image','fa':'جایگزینی تصویر','ru':'Заменить изображение','hy':'Փոխարինել նկարը'}[locale]
 path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
