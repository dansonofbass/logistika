import json
from pathlib import Path
messages={
 'en':{
  'INVALID_REQUEST':'Some request details are invalid. Your information is still here. Review the fields and try again.',
  'INVALID_IMAGE':'A reference image could not be processed. Please choose a valid JPG, PNG or WebP image and try again.',
  'REQUEST_TOO_LARGE':'The request is too large. Remove some reference images and try again. Your other details are preserved.',
  'SERVICE_UNAVAILABLE':'We cannot accept your request at the moment. Your details are preserved. Try again or contact support.',
  'SERVICE_BUSY':'The request service is busy. Please retry this same request in a moment.',
  'SUBMISSION_TIMEOUT':'We could not confirm your request in time. Your details are preserved. Retry this same request to avoid duplicates.',
  'SUBMISSION_UNCONFIRMED':'We could not confirm that your request was saved. Your details are preserved. Please retry this same request.'
 },
 'fa':{
  'INVALID_REQUEST':'بعضی از اطلاعات درخواست معتبر نیست. اطلاعات شما حفظ شده است. فیلدها را بررسی و دوباره تلاش کنید.',
  'INVALID_IMAGE':'یکی از تصاویر مرجع قابل پردازش نیست. لطفاً تصویر معتبر JPG، PNG یا WebP انتخاب و دوباره تلاش کنید.',
  'REQUEST_TOO_LARGE':'حجم درخواست زیاد است. چند تصویر مرجع را حذف و دوباره تلاش کنید. سایر اطلاعات شما حفظ شده است.',
  'SERVICE_UNAVAILABLE':'در حال حاضر امکان ثبت درخواست وجود ندارد. اطلاعات شما حفظ شده است. دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.',
  'SERVICE_BUSY':'سامانه ثبت درخواست مشغول است. کمی بعد همین درخواست را دوباره ارسال کنید.',
  'SUBMISSION_TIMEOUT':'ثبت درخواست در زمان مقرر تأیید نشد. اطلاعات شما حفظ شده است. برای جلوگیری از ثبت تکراری، همین درخواست را دوباره ارسال کنید.',
  'SUBMISSION_UNCONFIRMED':'ذخیره‌شدن درخواست تأیید نشد. اطلاعات شما حفظ شده است. لطفاً همین درخواست را دوباره ارسال کنید.'
 },
 'ru':{
  'INVALID_REQUEST':'Некоторые данные запроса некорректны. Информация сохранена в форме. Проверьте поля и повторите попытку.',
  'INVALID_IMAGE':'Не удалось обработать одно из изображений. Выберите корректный файл JPG, PNG или WebP и повторите попытку.',
  'REQUEST_TOO_LARGE':'Запрос слишком большой. Удалите несколько изображений и повторите попытку. Остальные данные сохранены.',
  'SERVICE_UNAVAILABLE':'Сейчас не удаётся принять запрос. Ваши данные сохранены. Повторите попытку или свяжитесь с поддержкой.',
  'SERVICE_BUSY':'Сервис занят. Через некоторое время повторите отправку этого же запроса.',
  'SUBMISSION_TIMEOUT':'Не удалось вовремя подтвердить сохранение. Ваши данные сохранены. Повторите этот же запрос, чтобы избежать дубликатов.',
  'SUBMISSION_UNCONFIRMED':'Не удалось подтвердить сохранение запроса. Ваши данные сохранены. Повторите отправку этого же запроса.'
 },
 'hy':{
  'INVALID_REQUEST':'Հարցման որոշ տվյալներ անվավեր են։ Ձեր տեղեկությունները պահպանված են։ Ստուգեք դաշտերը և կրկին փորձեք։',
  'INVALID_IMAGE':'Հղման նկարներից մեկը չհաջողվեց մշակել։ Ընտրեք վավեր JPG, PNG կամ WebP նկար և կրկին փորձեք։',
  'REQUEST_TOO_LARGE':'Հարցման ծավալը չափազանց մեծ է։ Հեռացրեք մի քանի նկար և կրկին փորձեք։ Մյուս տվյալները պահպանված են։',
  'SERVICE_UNAVAILABLE':'Այս պահին հնարավոր չէ ընդունել ձեր հարցումը։ Տվյալները պահպանված են։ Կրկին փորձեք կամ կապվեք աջակցության հետ։',
  'SERVICE_BUSY':'Հարցումների ծառայությունը զբաղված է։ Քիչ անց կրկին ուղարկեք նույն հարցումը։',
  'SUBMISSION_TIMEOUT':'Չհաջողվեց ժամանակին հաստատել հարցման պահպանումը։ Տվյալները պահպանված են։ Կրկնություններից խուսափելու համար կրկին ուղարկեք նույն հարցումը։',
  'SUBMISSION_UNCONFIRMED':'Չհաջողվեց հաստատել հարցման պահպանումը։ Տվյալները պահպանված են։ Կրկին ուղարկեք նույն հարցումը։'
 }
}
for locale,values in messages.items():
 p=Path(f'src/messages/{locale}.json')
 data=json.loads(p.read_text(encoding='utf-8'));data['submission']=values
 p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
