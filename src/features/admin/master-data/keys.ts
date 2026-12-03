import type { MasterResource, MasterRecord } from "./api";

// ISO 639-2 uses the two-letter identifier where one exists. Labels come from CLDR.
const languages =
  "aa ab ace ach ada ady afa afh af ain ak akk ale alg alt am ang anp apa ar arc an arn arp art arw as ast ath aus av ae awa ay az bad bai ba bal bm ban bas bat bej be bem bn ber bho bh bik bin bi bla bnt bo bs bra br btk bua bug bg byn cad cai car ca cau ceb cel cs ch chb ce chg chk chm chn cho chp chr cu cv chy cmc cnr cop kw co cpe cpf cpp cr crh crp csb cus cy dak da dar day del den de dgr din dv doi dra dsb dua dum dyu dz efi egy eka el elx en enm eo et eu ee ewo fan fo fa fat fj fil fi fiu fon fr frm fro frr frs fy ff fur gaa gay gba gem gez gil gd ga gl gv gmh goh gon gor got grb grc gn gsw gu gwi hai ht ha haw he hz hil him hi hit hmn ho hr hsb hu hup hy iba ig io ii ijo iu ie ilo ia inc id ine inh ik ira iro is it jv jbo ja jpr jrb kaa kab kac kl kam kn kar ks ka kr kaw kk kbd kha khi km kho ki rw ky kmb kok kv kg ko kos kpe krc krl kro kru kj kum ku kut lad lah lam lo la lv lez li ln lt lol loz lb lua lu lg lui lun luo lus mad mag mh mai mak ml man map mr mas mdf mdr men mga mic min mis mk mkh mg mt mnc mni mno moh mn mos mi ms mul mun mus mwl mwr my myn myv nah nai nap na nv nr nd ng nds ne new nia nic niu nl nn nb nog non no nqo nso nub nwc ny nym nyn nyo nzi oc oj or om osa os ota oto paa pag pal pam pa pap pau peo phi phn pi pl pon pt pra pro ps qu raj rap rar roa rm rom ro rn rup ru sad sg sah sai sal sam sa sas sat scn sco sel sem sga sgn shn sid si sio sit sla sk sl sma se smi smj smn sm sms sn sd snk sog so son st es sq sc srn sr srr ssa ss suk su sus sux sw sv syc syr ty tai ta tt te tem ter tet tg tl th tig ti tiv tkl tlh tli tmh tog to tpi tsi tn ts tk tum tup tr tut tvl tw tyv udm uga ug uk umb und ur uz vai ve vi vo vot wak wal war was wen wa wo xal xh yao yap yi yo ypk zap zbl zen zgh za zh znd zu zun zxx zza".split(
    " ",
  );
const currencies =
  "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CLF CLP CNY COP COU CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD USN UYI UYU UYW UZS VED VES VND VUV WST XAF XAG XAU XBA XBB XBC XBD XCD XDR XOF XPD XPF XPT XSU XTS XUA XXX YER ZAR ZMW ZWL".split(
    " ",
  );
export function canonicalChoices(resource: MasterResource) {
  if (resource === "identity-document-types")
    return [
      { key: "national_id", en: "National ID", ar: "الهوية الوطنية" },
      { key: "iqama", en: "Iqama", ar: "الإقامة" },
      { key: "passport", en: "Passport", ar: "جواز السفر" },
    ];
  if (resource !== "languages" && resource !== "currencies") return [];
  const type = resource === "languages" ? "language" : "currency";
  const en = new Intl.DisplayNames("en", { type, fallback: "none" });
  const ar = new Intl.DisplayNames("ar", { type, fallback: "none" });
  return (resource === "languages" ? languages : currencies)
    .flatMap((key) => {
      const name = en.of(key);
      return name ? [{ key, en: name, ar: ar.of(key) || name }] : [];
    })
    .sort((a, b) => a.en.localeCompare(b.en));
}
export function writable(resource: MasterResource, form: MasterRecord) {
  const keys = ["name_en", "name_ar", "is_active"];
  if (resource === "banks") keys.push("country_id");
  if (resource === "identity-document-types")
    keys.push("applies_to", "requires_expiry");
  if (resource === "document-types")
    keys.push(
      "allowed_mime_types",
      "description_en",
      "description_ar",
      "requires_expiry",
    );
  return Object.fromEntries(
    keys.filter((k) => form[k] !== undefined).map((k) => [k, form[k]]),
  );
}
export function changedFields(
  resource: MasterResource,
  form: MasterRecord,
  base: MasterRecord,
) {
  return Object.fromEntries(
    Object.entries(writable(resource, form)).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(base[key]),
    ),
  );
}
