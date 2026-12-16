import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import type { EmailValidationResult } from '../../src/shared/types.ts';

// Comprehensive built-in disposable / burner email domain blocklist
const BUILTIN_DISPOSABLE_DOMAINS = new Set<string>([
  '10minutemail.com',
  '10minutemail.net',
  '10minutemail.org',
  '20minutemail.com',
  '33mail.com',
  'anonbox.net',
  'binkmail.com',
  'bobmail.info',
  'burnermail.io',
  'byom.de',
  'chammy.info',
  'clrmail.com',
  'crazymailing.com',
  'deadaddress.com',
  'despam.it',
  'discard.email',
  'discardmail.com',
  'discardmail.de',
  'disposable-email.ml',
  'disposableaddress.com',
  'disposableemailaddresses.com',
  'dispostable.com',
  'dodgit.com',
  'dropmail.me',
  'e4ward.com',
  'email60.com',
  'emailfake.com',
  'emailigo.de',
  'emailinfive.com',
  'emailmiser.com',
  'emailnax.com',
  'emailondeck.com',
  'emailresort.com',
  'emailtemporanea.com',
  'emailtemporario.com.br',
  'emailthe.net',
  'emailwarden.com',
  'fakeinbox.com',
  'fakemail.fr',
  'fakemailgenerator.com',
  'fastacura.com',
  'filzmail.com',
  'fivemail.de',
  'fixmail.tk',
  'flyspam.com',
  'fudgerub.com',
  'garliclife.com',
  'generator.email',
  'get1mail.com',
  'getairmail.com',
  'getmails.eu',
  'getnada.com',
  'getonemail.com',
  'girlsundertheinfluence.com',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'harakirimail.com',
  'hatespam.org',
  'hidemail.de',
  'hmamail.com',
  'hopemail.biz',
  'ieatspam.eu',
  'ieatspam.info',
  'ihateyoualot.info',
  'imails.info',
  'inboxalias.com',
  'inboxbear.com',
  'inboxclean.com',
  'incognitomail.com',
  'incognitomail.net',
  'incognitomail.org',
  'instant-mail.de',
  'ipoo.org',
  'jetable.com',
  'jetable.fr.nf',
  'jetable.net',
  'jetable.org',
  'jnxjn.com',
  'junk1e.com',
  'kasmail.com',
  'killmail.com',
  'killmail.net',
  'klzlk.com',
  'kurzepost.de',
  'letthemeatspam.com',
  'lhsdv.com',
  'lookugly.com',
  'lr78.com',
  'm4ilweb.info',
  'mail-temporaire.fr',
  'mail.by',
  'mail2rss.org',
  'mail333.com',
  'mailbidon.com',
  'mailcatch.com',
  'maildrop.cc',
  'maileater.com',
  'mailexpire.com',
  'mailfa.tk',
  'mailforspam.com',
  'mailfreeonline.com',
  'mailguard.me',
  'mailimate.com',
  'mailin8r.com',
  'mailinater.com',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'mailinator2.com',
  'mailincubator.com',
  'mailismagic.com',
  'mailme.ir',
  'mailme.lv',
  'mailmetrash.com',
  'mailmoat.com',
  'mailna.in',
  'mailna.me',
  'mailnesia.com',
  'mailnull.com',
  'mailorg.org',
  'mailpick.biz',
  'mailrock.biz',
  'mailsac.com',
  'mailscrap.com',
  'mailseal.de',
  'mailshell.com',
  'mailsiphon.com',
  'mailslapping.com',
  'mailslite.com',
  'mailtemp.info',
  'mailtothis.com',
  'mailtrash.net',
  'mailzilla.com',
  'makemetheking.com',
  'mbx.cc',
  'meltmail.com',
  'messagebeamer.de',
  'mezimages.net',
  'mintemail.com',
  'moakt.com',
  'moburl.com',
  'mohmal.com',
  'moncourrier.fr.nf',
  'monemail.fr.nf',
  'monmail.fr.nf',
  'mt2009.com',
  'mt2014.com',
  'mx0.wwwnew.eu',
  'mycleaninbox.net',
  'mypartyclip.de',
  'mytemp.email',
  'mytempemail.com',
  'mytrashmail.com',
  'nada.email',
  'neomailbox.com',
  'nepwk.com',
  'nervmich.net',
  'nervtmich.net',
  'netmails.com',
  'netmails.net',
  'neverbox.com',
  'no-spam.ws',
  'nobulk.com',
  'noclickemail.com',
  'nogmailspam.info',
  'nomail.xl.cx',
  'nomail2me.com',
  'nomorespamemails.com',
  'nospam.ze.tc',
  'nospam4.us',
  'nospamfor.us',
  'nospamthanks.info',
  'notmailinator.com',
  'nowmymail.com',
  'objectmail.com',
  'obobbo.com',
  'oneoffemail.com',
  'onewaymail.com',
  'onlatedotcom.info',
  'online.ms',
  'oopi.org',
  'ordinaryamerican.net',
  'otherinbox.com',
  'ourklips.com',
  'outlawspam.com',
  'ovpn.to',
  'owlpic.com',
  'pancakemail.com',
  'pimpedupmyspace.com',
  'pjjkp.com',
  'plexolan.de',
  'pokemail.net',
  'politikerclub.de',
  'poofy.org',
  'pookmail.com',
  'privacy.net',
  'proxymail.eu',
  'prtnx.com',
  'putthisinyourspamdatabase.com',
  'qq.com.cn',
  'quickinbox.com',
  'rcpt.at',
  'reallymymail.com',
  'recode.me',
  'recursor.net',
  'regbypass.com',
  'rmqkr.net',
  'rppkn.com',
  'rtrtr.com',
  's0ny.net',
  'safe-mail.net',
  'safersignup.de',
  'safetymail.info',
  'safetypost.de',
  'sandelf.de',
  'saynotospams.com',
  'selfdestructingmail.com',
  'sendspamhere.com',
  'sharklasers.com',
  'shieldedmail.com',
  'shiftmail.com',
  'shitmail.me',
  'shitmail.org',
  'shortmail.net',
  'sibmail.com',
  'skeefmail.com',
  'slaskpost.se',
  'slopsbox.com',
  'smellfear.com',
  'snakemail.com',
  'sneakemail.com',
  'sofimail.com',
  'sofort-mail.de',
  'sogetthis.com',
  'soodonims.com',
  'spam.la',
  'spam.su',
  'spam4.me',
  'spamavert.com',
  'spambob.com',
  'spambob.net',
  'spambob.org',
  'spambog.com',
  'spambog.de',
  'spambog.ru',
  'spambox.info',
  'spambox.irishspringrealty.com',
  'spambox.us',
  'spamcannon.com',
  'spamcannon.net',
  'spamcero.com',
  'spamcon.org',
  'spamcorptastic.com',
  'spamcowboy.com',
  'spamcowboy.net',
  'spamcowboy.org',
  'spamday.com',
  'spamex.com',
  'spamfree24.com',
  'spamfree24.de',
  'spamfree24.eu',
  'spamfree24.info',
  'spamfree24.net',
  'spamfree24.org',
  'spamgourmet.com',
  'spamherelots.com',
  'spamhereplease.com',
  'spamhole.com',
  'spamify.com',
  'spaminator.de',
  'spamkill.info',
  'spaml.com',
  'spaml.de',
  'spammotel.com',
  'spamobox.com',
  'spamoff.de',
  'spamslicer.com',
  'spamspot.com',
  'spamthis.co.uk',
  'spamthisplease.com',
  'spamtrail.com',
  'speed.1s.fr',
  'supergreatmail.com',
  'supermailer.jp',
  'suremail.info',
  'tagyourself.com',
  'teewars.org',
  'teleworm.com',
  'teleworm.us',
  'temp-mail.com',
  'temp-mail.de',
  'temp-mail.org',
  'temp-mail.ru',
  'tempail.com',
  'tempalias.com',
  'tempe-mail.com',
  'tempemail.biz',
  'tempemail.co.za',
  'tempemail.com',
  'tempemail.net',
  'tempinbox.co.uk',
  'tempinbox.com',
  'tempmail.eu',
  'tempmail.it',
  'tempmail.us',
  'tempmail2.com',
  'tempmaildemo.com',
  'tempmailer.com',
  'tempmailer.de',
  'tempmailo.com',
  'tempomail.fr',
  'temporarily.de',
  'temporarioemail.com.br',
  'temporaryemail.net',
  'temporaryforwarding.com',
  'temporaryinbox.com',
  'tempr.email',
  'thanksnospam.info',
  'thankyou2010.com',
  'thisisnotmyrealemail.com',
  'throwawayemailaddress.com',
  'throwawaymail.com',
  'tmail.ws',
  'tmailinator.com',
  'tmpmail.net',
  'tmpmail.org',
  'tradermail.info',
  'trash-amil.com',
  'trash-mail.at',
  'trash-mail.com',
  'trash-mail.de',
  'trash2009.com',
  'trashemail.de',
  'trashmail.at',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashmail.org',
  'trashmail.ws',
  'trashmailer.com',
  'trashymail.com',
  'trashymail.net',
  'trillianpro.com',
  'turual.com',
  'twinmail.de',
  'tyldd.com',
  'uggsrock.com',
  'upliftnow.com',
  'uplipht.com',
  'venompen.com',
  'veryrealemail.com',
  'viditag.com',
  'viewcastmedia.com',
  'viewcastmedia.net',
  'viewcastmedia.org',
  'webm4il.info',
  'wegwerfadresse.de',
  'wegwerfemail.de',
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'wh4f.org',
  'whyspam.me',
  'willselfdestruct.com',
  'winemaven.info',
  'wronghead.com',
  'wuzup.net',
  'wuzupmail.net',
  'www.e4ward.com',
  'www.mailinator.com',
  'wwwnew.eu',
  'xagloo.com',
  'xemaps.com',
  'xents.com',
  'xmaily.com',
  'xoxy.net',
  'yapped.net',
  'yeah.net',
  'yep.it',
  'yogamaven.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'yuurok.com',
  'zehnminutenmail.de',
  'zippymail.info',
  'zoaxe.com',
  'zoemail.net',
  'zoemail.org',
  'zomg.info',
  // Modern high-volume throwaway & rotating inbox networks (Mail.tm, Mail.gw, 1secmail, FakeMailGenerator, Internxt/Tmailor relays, Yopmail mirrors)
  '1secmail.com',
  '1secmail.net',
  '1secmail.org',
  '10minutemail.be',
  '10minutemail.co.uk',
  '10minutemail.co.za',
  '10minutemail.de',
  '10minutemail.nl',
  '10minutemail.pl',
  '10minutemail.ru',
  '10minutemail.us',
  '10mail.org',
  '10mail.tk',
  '12houremail.com',
  '20email.eu',
  '30minutemail.com',
  '4warding.com',
  '60minutemail.com',
  'armyspy.com',
  'bareed.ws',
  'blondmail.com',
  'bugmenot.com',
  'chapsmail.com',
  'cheatmail.de',
  'chitthi.in',
  'clowmail.com',
  'cool.fr.nf',
  'courriel.fr.nf',
  'courrieltemporaire.com',
  'cuvox.de',
  'dayrep.com',
  'dcctb.com',
  'devnullmail.com',
  'dpd.icu',
  'dpptd.com',
  'dropjar.com',
  'dump-email.info',
  'dumpmail.de',
  'easytrashmail.com',
  'einrot.com',
  'emailtemporar.ro',
  'emailz.cf',
  'emailz.ga',
  'emailz.gq',
  'emailz.ml',
  'esiix.com',
  'fakemailz.com',
  'fexbox.org',
  'fexpost.com',
  'fivermail.com',
  'fleckens.hu',
  'garbagemail.org',
  'getnada.cc',
  'gimpmail.com',
  'guerillamail.biz',
  'guerillamail.com',
  'guerillamail.de',
  'guerillamail.info',
  'guerillamail.net',
  'guerillamail.org',
  'guerrillamail.uk',
  'gustr.com',
  'guysmail.com',
  'inboxkitten.com',
  'inboxes.com',
  'inpwa.com',
  'instantemailaddress.com',
  'intopwa.com',
  'jourrapide.com',
  'jq600.com',
  'laafd.com',
  'labworld.org',
  'lazyinbox.com',
  'linshiyouxiang.net',
  'mail.gw',
  'mail.tm',
  'mail7.io',
  'mailforspam.com',
  'mailfree.ga',
  'mailfree.gq',
  'mailfree.ml',
  'mailhero.io',
  'mailinator.co.uk',
  'mailinator.info',
  'mailinator.us',
  'mailinator0.com',
  'mailinator1.com',
  'mailinator3.com',
  'mailjunk.cf',
  'mailjunk.ga',
  'mailjunk.gq',
  'mailjunk.ml',
  'mailjunk.tk',
  'mailna.biz',
  'mailna.co',
  'mailox.fun',
  'mailpoof.com',
  'mailto.plus',
  'mega.zik.dj',
  'moakt.cc',
  'moakt.co',
  'moakt.ws',
  'mohmal.im',
  'mohmal.in',
  'mohmal.tech',
  'my10minutemail.com',
  'mytempmail.com',
  'nada.ltd',
  'nospammail.net',
  'odnorazovoe.ru',
  'replyloop.com',
  'rhyta.com',
  'robot-mail.com',
  'rteet.com',
  'sinnlos-mail.de',
  'spamfree.eu',
  'spamgoes.in',
  'spamgourmet.net',
  'spamgourmet.org',
  'spamtroll.net',
  'superrito.com',
  'tafmail.com',
  'temp-mail.io',
  'tempmail.dev',
  'tempmail.ninja',
  'tempmail.plus',
  'temporaryemail.us',
  'temporarymailaddress.com',
  'throwam.com',
  'tmailor.com',
  'tofeat.com',
  'trash-mail.ga',
  'trash-mail.gq',
  'trash-mail.ml',
  'trash-mail.tk',
  'trashmail.fr',
  'trashmail.io',
  'tupmail.com',
  'txcct.com',
  'vddaz.com',
  'vintomaper.com',
  'vomoto.com',
  'wegwerfemail.com',
  'wegwerfmail.info',
  'wwjmp.com',
  'xojxe.com',
  'yoggm.com',
  'yopmail.gq',
  'yopmail.ml',
  'yopmail.pp.ua',
  'zehra.uk',
  'zeroe.ml',
]);

const DISPOSABLE_DOMAIN_KEYWORDS = [
  'yopmail',
  'mailinator',
  'guerrillamail',
  'guerillamail',
  'sharklasers',
  'temp-mail',
  'tempmail',
  '10minutemail',
  '20minutemail',
  '30minutemail',
  'trash-mail',
  'trashmail',
  'throwawaymail',
  'burnermail',
  'harakirimail',
  'getnada',
  'emailondeck',
  'dispostable',
  '1secmail',
  'tmpmail',
  'fakemailgenerator',
  'maildrop',
  'mohmal',
  'wegwerfmail',
  'wegwerfemail',
];

const DISPOSABLE_MX_HOST_MARKERS = [
  'yopmail.',
  'mailinator.',
  'guerrillamail.',
  'sharklasers.',
  'temp-mail.',
  'tempmail.',
  'trashmail.',
  'trash-mail.',
  '10minutemail.',
  'maildrop.',
  'mailsac.',
  'dispostable.',
  'discard.email',
  'moakt.',
  'harakirimail.',
  '1secmail.',
  'mail.tm',
  'mail.gw',
  'mohmal.',
  'getnada.',
  'burnermail.',
  'fakemailgenerator.',
  'anonbox.',
  'dropmail.',
  'emailondeck.',
  'generator.email',
  'tmailor.',
  'mailnesia.',
  'crazymailing.',
  'spamgourmet.',
];

const RESERVED_OR_TEST_DOMAINS = new Set<string>([
  'example.com',
  'example.org',
  'example.net',
  'example.edu',
  'example.fr',
  'example.de',
  'example.co.uk',
  'test.com',
  'test.org',
  'test.net',
  'test.fr',
  'test.io',
  'test.dev',
  'fake.com',
  'fake.org',
  'fake.fr',
  'fake.email',
  'fakemail.com',
  'dummy.com',
  'invalid.com',
  'invalid.email',
  'nomail.com',
  'noemail.com',
  'none.com',
  'asdf.com',
  'qwerty.com',
  'azerty.com',
  'localhost',
  'localhost.localdomain',
  'mail.test',
  'mail.local',
  'demo.local',
]);

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmali.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gamil.fr': 'gmail.fr',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmal.fr': 'hotmail.fr',
  'hotmai.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outook.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outloook.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yaho.fr': 'yahoo.fr',
  'yhoo.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'icluod.com': 'icloud.com',
  'iclould.com': 'icloud.com',
  'protonmal.com': 'protonmail.com',
  'wanado.fr': 'wanadoo.fr',
  'oranage.fr': 'orange.fr',
};

const SUSPICIOUS_LOCAL_EXACT = new Set<string>([
  'test',
  'testing',
  'tester',
  'testuser',
  'testaccount',
  'testmail',
  'fake',
  'fakeuser',
  'fakemail',
  'fakeaccount',
  'faux',
  'fauxcompte',
  'comptefaux',
  'exemple',
  'dummy',
  'dummyuser',
  'demo',
  'sample',
  'asdf',
  'asdfgh',
  'qwerty',
  'qwertyuiop',
  'azerty',
  'azertyuiop',
  'zxcvbn',
  'blabla',
  'blablabla',
  '1234',
  '12345',
  '123456',
  '123456789',
  '000000',
  'abcdef',
  'temp',
  'temporary',
  'jetable',
  'spam',
  'trash',
  'junk',
  'noreply',
  'no-reply',
  'nobody',
  'none',
  'null',
  'undefined',
]);

const SUBADDRESS_PLUS_DOMAINS = new Set<string>([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'hotmail.fr',
  'live.com',
  'live.fr',
  'msn.com',
  'yahoo.com',
  'yahoo.fr',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'fastmail.com',
  'gmx.com',
  'gmx.fr',
  'yandex.com',
  'yandex.ru',
]);

export function canonicalizeEmail(rawEmail: string): {
  normalizedEmail: string;
  canonicalEmail: string;
  canonicalHash: string;
  localPart: string;
  domain: string;
} {
  const normalized = rawEmail.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === normalized.length - 1) {
    return {
      normalizedEmail: normalized,
      canonicalEmail: normalized,
      canonicalHash: crypto.createHash('sha256').update(normalized, 'utf8').digest('hex'),
      localPart: '',
      domain: '',
    };
  }

  let local = normalized.slice(0, atIndex);
  let domain = normalized.slice(atIndex + 1);

  if (domain === 'googlemail.com') {
    domain = 'gmail.com';
  }

  let canonicalLocal = local;
  if (SUBADDRESS_PLUS_DOMAINS.has(domain) || canonicalLocal.includes('+')) {
    const plusIdx = canonicalLocal.indexOf('+');
    if (plusIdx > 0) {
      canonicalLocal = canonicalLocal.slice(0, plusIdx);
    }
  }

  if (domain === 'gmail.com') {
    canonicalLocal = canonicalLocal.replace(/\./g, '');
  }

  const canonicalEmail = `${canonicalLocal}@${domain}`;
  const canonicalHash = crypto.createHash('sha256').update(canonicalEmail, 'utf8').digest('hex');

  return {
    normalizedEmail: normalized,
    canonicalEmail,
    canonicalHash,
    localPart: local,
    domain,
  };
}

export function maskEmailAddress(email: string): string {
  const clean = email.trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

export function isSyntaxValidEmail(email: string): boolean {
  if (!email || email.length > 254 || email.includes(' ')) return false;
  // Reject control, whitespace, zero-width, or non-ASCII homograph characters
  if (/[\u0000-\u001F\u007F-\uFFFF]/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  if (!domain.includes('.')) return false;
  const labels = domain.split('.');
  const tld = labels[labels.length - 1];
  if (!tld || tld.length < 2 || !/^[a-z0-9-]+$/i.test(tld)) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) return false;
  if (!labels.every((l) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(l))) return false;
  return true;
}

export function getDomainSuffixes(domain: string): string[] {
  const parts = domain.toLowerCase().split('.').filter(Boolean);
  const suffixes: string[] = [];
  for (let i = 0; i <= parts.length - 2; i += 1) {
    suffixes.push(parts.slice(i).join('.'));
  }
  return suffixes;
}

export function isDisposableDomainMatch(
  domain: string,
  customBlockedDomains?: Set<string>,
  customAllowedDomains?: Set<string>,
): boolean {
  const cleanDomain = domain.trim().toLowerCase();
  const suffixes = getDomainSuffixes(cleanDomain);
  if (suffixes.some((s) => customAllowedDomains?.has(s))) {
    return false;
  }
  if (suffixes.some((s) => BUILTIN_DISPOSABLE_DOMAINS.has(s) || customBlockedDomains?.has(s))) {
    return true;
  }
  if (DISPOSABLE_DOMAIN_KEYWORDS.some((kw) => cleanDomain.includes(kw))) {
    return true;
  }
  return false;
}

export function isDisposableMxHost(mxHost: string): boolean {
  const host = mxHost.trim().toLowerCase().replace(/\.$/, '');
  if (!host || host === '.') return false;
  if (isDisposableDomainMatch(host)) return true;
  return DISPOSABLE_MX_HOST_MARKERS.some((marker) => host.includes(marker));
}

function isFakeOrTestLocalOrDomain(local: string, domain: string): boolean {
  if (RESERVED_OR_TEST_DOMAINS.has(domain)) return true;
  if (
    domain.endsWith('.test') ||
    domain.endsWith('.invalid') ||
    domain.endsWith('.example') ||
    domain.endsWith('.local') ||
    domain.endsWith('.localhost') ||
    domain.endsWith('.arpa')
  ) {
    return true;
  }

  const baseLocal = local.split('+')[0].replace(/[._-]/g, '');
  if (SUSPICIOUS_LOCAL_EXACT.has(local) || SUSPICIOUS_LOCAL_EXACT.has(baseLocal)) {
    return true;
  }

  if (/^(test|fake|dummy|demo|spam|jetable|faux|exemple)(?:user|account|mail|compte)?[0-9]{0,6}$/i.test(baseLocal)) {
    return true;
  }

  // Repeated single character local-part e.g. aaaaa@domain.com or aaa123@domain.com
  if (baseLocal.length >= 4 && /^([a-z0-9])\1+$/i.test(baseLocal)) {
    return true;
  }
  if (/^([a-z])\1{2,}[0-9]+$/i.test(baseLocal)) {
    return true;
  }

  // Numeric-only long meaningless local-part e.g. 1234567890@gmail.com
  if (/^[0-9]{5,}$/.test(baseLocal)) {
    return true;
  }

  // Obvious keyboard mash
  if (/^(azerty|qwerty|qwertz|asdfgh|zxcvbn|123456|abcdef)[a-z0-9]*$/i.test(baseLocal)) {
    return true;
  }

  return false;
}

export async function inspectDomainMailExchange(domain: string): Promise<{
  hasMailExchange: boolean;
  mxHosts: string[];
}> {
  const timeoutMs = 3500;
  let sawTransientError = false;
  const withTimeout = <T>(p: Promise<T>): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('DNS_TIMEOUT')), timeoutMs)),
    ]);

  const trackDnsErr = (err: any) => {
    const code = String(err?.code || err?.message || '');
    if (
      code.includes('DNS_TIMEOUT') ||
      code === 'ETIMEOUT' ||
      code === 'EAI_AGAIN' ||
      code === 'ECONNREFUSED'
    ) {
      sawTransientError = true;
    }
  };

  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    const validHosts = Array.isArray(mx)
      ? mx
          .map((r) => String(r.exchange || '').trim().replace(/\.$/, '').toLowerCase())
          .filter((host) => host.length > 0 && host !== '.')
      : [];
    if (validHosts.length > 0) {
      return { hasMailExchange: true, mxHosts: validHosts };
    }
    // Explicit empty or Null MX (RFC 7505 "0 .") means the domain does not accept mail
    return { hasMailExchange: false, mxHosts: [] };
  } catch (err) {
    trackDnsErr(err);
  }

  if (sawTransientError) {
    return { hasMailExchange: true, mxHosts: [] };
  }
  return { hasMailExchange: false, mxHosts: [] };
}

export async function verifyDomainHasMailExchange(domain: string): Promise<boolean> {
  const inspected = await inspectDomainMailExchange(domain);
  return inspected.hasMailExchange;
}

export interface EmailShieldOptions {
  blockDisposableEmails: boolean;
  blockFakeAndTestEmails: boolean;
  blockDuplicateCanonicalEmails: boolean;
  verifyMxRecords: boolean;
  customBlockedDomains?: Set<string>;
  customAllowedDomains?: Set<string>;
  officialDemoEmails?: Set<string>;
  isDuplicateCanonical?: (canonicalHash: string) => Promise<boolean>;
  skipMxCheck?: boolean;
}

export async function validateEmailWithShield(
  rawEmail: string,
  options: EmailShieldOptions,
): Promise<EmailValidationResult> {
  const { normalizedEmail, canonicalEmail, canonicalHash, localPart, domain } =
    canonicalizeEmail(rawEmail);

  if (!isSyntaxValidEmail(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      canonicalHash,
      domain,
      reasonCode: 'invalid_syntax',
      message:
        'Nous vous invitons à vérifier le format de votre adresse e-mail (ex. : prenom.nom@entreprise.com).',
    };
  }

  // Official demo accounts bypass test/fake heuristics cleanly
  if (options.officialDemoEmails?.has(normalizedEmail)) {
    return {
      valid: true,
      normalizedEmail,
      canonicalEmail,
      canonicalHash,
      domain,
      message: 'Adresse e-mail vérifiée.',
    };
  }

  // Typo suggestion check
  if (COMMON_DOMAIN_TYPOS[domain]) {
    const suggestedDomain = COMMON_DOMAIN_TYPOS[domain];
    const suggested = `${localPart}@${suggestedDomain}`;
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      canonicalHash,
      domain,
      reasonCode: 'typo_suggestion',
      suggestion: suggested,
      message: `Il semble y avoir une petite faute de frappe dans votre domaine. Vouliez-vous écrire « ${suggested} » ?`,
    };
  }

  const isExplicitlyAllowed = getDomainSuffixes(domain).some((s) => options.customAllowedDomains?.has(s));

  // Disposable domain check (builtin 500+ list + all parent suffixes + keyword heuristics + admin custom rules)
  if (options.blockDisposableEmails && !isExplicitlyAllowed) {
    if (isDisposableDomainMatch(domain, options.customBlockedDomains, options.customAllowedDomains)) {
      return {
        valid: false,
        normalizedEmail,
        canonicalEmail,
        canonicalHash,
        domain,
        reasonCode: 'disposable_domain',
        message:
          'Pour protéger votre espace et garantir la récupération de votre compte, les adresses temporaires ou jetables ne sont pas acceptées. Merci d’utiliser votre adresse professionnelle ou personnelle permanente.',
      };
    }
  }

  // Fake / Test email check
  if (options.blockFakeAndTestEmails && !isExplicitlyAllowed) {
    if (isFakeOrTestLocalOrDomain(localPart, domain)) {
      return {
        valid: false,
        normalizedEmail,
        canonicalEmail,
        canonicalHash,
        domain,
        reasonCode: 'fake_or_test_email',
        message:
          'Pour la sécurité de tous les membres, les adresses de test ou factices ne sont pas autorisées. Merci d’indiquer une véritable adresse e-mail active.',
      };
    }
  }

  // Duplicate canonical email check (+alias / Gmail dot tricks)
  if (options.blockDuplicateCanonicalEmails && options.isDuplicateCanonical) {
    const duplicate = await options.isDuplicateCanonical(canonicalHash);
    if (duplicate) {
      return {
        valid: false,
        normalizedEmail,
        canonicalEmail,
        canonicalHash,
        domain,
        reasonCode: 'duplicate_canonical',
        message:
          'Un compte existe déjà pour cette boîte e-mail (y compris via alias « + » ou variante de domaine). Connectez-vous à votre compte existant ou utilisez une autre boîte.',
      };
    }
  }

  // Live DNS/MX validation + rotating disposable MX-host fingerprinting
  if (options.verifyMxRecords && !options.skipMxCheck) {
    const inspected = await inspectDomainMailExchange(domain);
    if (!inspected.hasMailExchange) {
      return {
        valid: false,
        normalizedEmail,
        canonicalEmail,
        canonicalHash,
        domain,
        reasonCode: 'no_mx_record',
        message:
          'Ce domaine ne semble pas pouvoir recevoir d’e-mails actuellement (aucun serveur mail actif détecté). Vérifiez l’orthographe ou utilisez une autre adresse.',
      };
    }
    if (
      options.blockDisposableEmails &&
      !isExplicitlyAllowed &&
      inspected.mxHosts.some((host) => isDisposableMxHost(host))
    ) {
      return {
        valid: false,
        normalizedEmail,
        canonicalEmail,
        canonicalHash,
        domain,
        reasonCode: 'disposable_domain',
        message:
          'Ce domaine s’appuie sur un serveur d’e-mails temporaires ou jetables et ne peut pas être utilisé. Merci d’indiquer une adresse permanente.',
      };
    }
  }

  return {
    valid: true,
    normalizedEmail,
    canonicalEmail,
    canonicalHash,
    domain,
    message: 'Adresse e-mail valide et protégée.',
  };
}
