/**
 * SMS patterns as data. The database table personal_finance_sms_patterns is the
 * source of truth; these defaults seed it and are used until it exists.
 * Client-safe: no server imports.
 */

export const smsProviders = ["telebirr", "cbe", "siinqee"] as const;
export const smsPatternActions = ["transaction", "ignore", "companion"] as const;

export type SmsPatternOptions = {
  /** Why a matching message is skipped (ignore patterns). */
  reason?: string;
  /** Do not ignore when the message also matches this. */
  unless?: string;
  /** Output templates: {counterparty} {ref} {account} {last4} {phone} or any named group. */
  counterparty?: string;
  description?: string;
  counterparty_strip?: string;
  /** The counterparty is a bank name; transfers to my own banks are internal. */
  bank?: boolean;
  own_bank_category?: string;
  small_max?: number;
  small_category?: string;
  category_when?: { match: string; category: string };
  /** A reference containing `match` is a transfer to one of my own accounts. */
  ref_transfer?: { match: string; provider: (typeof smsProviders)[number] };
  ref_patterns?: string[];
  ref_hash?: "body" | "values";
  amount_includes_fee?: boolean;
  prefer_header_time?: boolean;
  needs_review?: boolean;
  tags?: string[];
  /** The plain-text template the regular expression was built from, if any. */
  template?: string;
};

export type SmsPattern = {
  id?: string;
  key: string;
  provider: (typeof smsProviders)[number];
  name: string;
  action: (typeof smsPatternActions)[number];
  direction: "in" | "out" | null;
  /** Regular expression source (case-insensitive) using named groups. */
  pattern: string;
  category_slug: string;
  priority: number;
  options: SmsPatternOptions;
  sample?: string;
  is_active?: boolean;
};

export const DEFAULT_SMS_PATTERNS: SmsPattern[] = [
  {
    key: "tb_notice",
    provider: "telebirr",
    name: "System or error notice",
    action: "ignore",
    direction: null,
    pattern: "Dhiifama,\\s*lakkoofsi iccitii|card number is created|wrong pin|incorrect pin",
    category_slug: "uncategorized",
    priority: 10,
    options: {"reason": "Telebirr system/error notice"},
  },
  {
    key: "tb_bank_in_en",
    provider: "telebirr",
    name: "Money in from a bank (English)",
    action: "transaction",
    direction: "in",
    pattern: "received\\s+(?:ETB|Qarshii)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+by transaction number\\s+(?<ref>[A-Z0-9]+)\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s+from\\s+(?<counterparty>.+?)\\s+to your telebirr Account[\\s\\S]*?(?:current\\s+(?:E-Money Account\\s+)?balance\\s+is|balance\\s+is)\\s*(?:ETB|Qarshii)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "received-from-people",
    priority: 100,
    options: {"bank": true, "own_bank_category": "internal-transfer", "description": "From {counterparty} ({ref})"},
  },
  {
    key: "tb_bank_in_om",
    provider: "telebirr",
    name: "Money in from a bank (Oromo)",
    action: "transaction",
    direction: "in",
    pattern: "Lakkoofsa daddabarsa\\s+(?<ref>[A-Z0-9]+)\\s+tin\\s+gaafa\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2}),?\\s*(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+(?<counterparty>.+?)\\s+irraa gara lakkoofsa herreega telebirr[\\s\\S]*?(?:Herregni amma telebirr keessaa qabdan|Hafteen herregaa amma qabdan)\\s*(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "received-from-people",
    priority: 110,
    options: {"bank": true, "own_bank_category": "internal-transfer", "description": "From {counterparty} ({ref})"},
  },
  {
    key: "tb_bank_out_en",
    provider: "telebirr",
    name: "Transfer to a bank (English)",
    action: "transaction",
    direction: "out",
    pattern: "transferred\\s+(?:ETB|Qarshii)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+successfully\\s+from your telebirr account\\s+\\d+\\s+to\\s+(?<counterparty>.+?)\\s+account number\\s+(?<account>[0-9*]+)\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.[\\s\\S]*?telebirr transaction number is\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?service fee is\\s+(?:ETB|Qarshii)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+and\\s+15% VAT[^.]*?(?:ETB|Qarshii)\\s*(?<fee2>[\\d,]+\\.\\d{2})[\\s\\S]*?current(?:\\s+E-Money Account)?\\s+balance is\\s+(?:ETB|Qarshii)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "bank-transfers-people",
    priority: 120,
    options: {"bank": true, "own_bank_category": "internal-transfer", "counterparty": "{counterparty} ({last4})", "description": "To {counterparty} {account} ({ref})"},
  },
  {
    key: "tb_bank_out_om",
    provider: "telebirr",
    name: "Transfer to a bank (Oromo)",
    action: "transaction",
    direction: "out",
    pattern: "(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+herrega telebirr keessan\\s+\\d+\\s+irraa gara herrega\\s+(?<counterparty>.+?)\\s+lakkoofsa herrega\\s+(?<account>[0-9*]+)\\s+gaafa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+ergitanii jirtu\\.[\\s\\S]*?Lakkoofsi daddabarsa telebirr keessanii\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Kaffaltiin tajaajilla\\s+(?:Qarshii|ETB)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+dha\\.\\s*Kaffaltiin tajaajilla\\s*\\(VAT 15% dabalatee\\)\\s+(?:Qarshii|ETB)\\s*(?<fee2>[\\d,]+\\.\\d{2})\\s+dha\\.[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "bank-transfers-people",
    priority: 130,
    options: {"bank": true, "own_bank_category": "internal-transfer", "counterparty": "{counterparty} ({last4})", "description": "To {counterparty} {account} ({ref})"},
  },
  {
    key: "tb_card_fee_en",
    provider: "telebirr",
    name: "Card issuance fee",
    action: "transaction",
    direction: "out",
    pattern: "paid one-time fee of\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+for\\s+(?<item>.+?)\\s+to\\s+(?<counterparty>.+?)\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.[\\s\\S]*?transaction number is\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?current balance is\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "card-issuance-fee",
    priority: 140,
    options: {"description": "{item} ({ref})", "tags": ["fee"]},
  },
  {
    key: "tb_service_fee_en",
    provider: "telebirr",
    name: "Service fee (English)",
    action: "transaction",
    direction: "out",
    pattern: "paid\\s+(?:ETB|Qarshii)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+for service fee to\\s+(?<counterparty>.+?)\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.[\\s\\S]*?service fee is\\s+(?:ETB|Qarshii)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+and\\s+15% VAT[^.]*?(?:ETB|Qarshii)\\s*(?<fee2>[\\d,]+\\.\\d{2})\\.[\\s\\S]*?transaction number is\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?balance is\\s+(?:ETB|Qarshii)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "service-fee",
    priority: 150,
    options: {"description": "Service fee to {counterparty} ({ref})"},
  },
  {
    key: "tb_service_fee_om",
    provider: "telebirr",
    name: "Service fee (Oromo)",
    action: "transaction",
    direction: "out",
    pattern: "(?:Kabajamoo\\s+\\S+\\s+)?(?<counterparty>.+?)\\s+waliin gaafa guyyaa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+Kaffaltii Tajaajila\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+kafaltanii jirtu\\.[\\s\\S]*?Kafaltiin tajaajilaa\\s+(?:Qarshii|ETB)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+and\\s+VAT 15%[^.]*?(?:Qarshii|ETB)\\s*(?<fee2>[\\d,]+\\.\\d{2})[\\s\\S]*?Lakkoofsi sochii herregaa keessan\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "service-fee",
    priority: 160,
    options: {"counterparty_strip": "^Kabajamoo\\s+[^0-9]+", "description": "Service fee to {counterparty} ({ref})"},
  },
  {
    key: "tb_package_om",
    provider: "telebirr",
    name: "Package or airtime",
    action: "transaction",
    direction: "out",
    pattern: "Gaafa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.?\\s*kuufama\\s+(?<counterparty>.+?)\\s+Lakkoofsa\\s+(?<phone>\\d+)\\s*f\\s+bitaaniif\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+kaffaltanii jirtu\\.[\\s\\S]*?Lakkoofsi sochii maallaqaa keessan\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "packages",
    priority: 170,
    options: {"description": "{counterparty} for {phone} ({ref})", "category_when": {"match": "airtime", "category": "airtime-data"}},
  },
  {
    key: "tb_merchant_om",
    provider: "telebirr",
    name: "Shop payment",
    action: "transaction",
    direction: "out",
    pattern: "gaafa guyyaa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+Daldala\\s+(?<counterparty>.+?)\\s+waliin raawwattaniif\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+kaffaltanii jirtu\\.[\\s\\S]*?Lakkoofsi sochii herregaa keessan\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "shop-payment",
    priority: 180,
    options: {"description": "Merchant payment: {counterparty} ({ref})"},
  },
  {
    key: "tb_cashout_om",
    provider: "telebirr",
    name: "Agent cash-out",
    action: "transaction",
    direction: "out",
    pattern: "gaafa guyyaa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+karaa bakka bu['’]aa teeleebirrii\\s+(?<agent>[0-9]+)\\s+tiin\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+baasii gootanii jirtu\\.[\\s\\S]*?Kafaltiin tajaajilaa\\s+(?:Qarshii|ETB)\\s*(?<fee>[\\d,]+\\.\\d{2})[\\s\\S]*?VAT 15%[^.]*?(?:Qarshii|ETB)\\s*(?<fee2>[\\d,]+\\.\\d{2})\\s+dha\\.[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})(?:[\\s\\S]*?receipt\\/(?<ref>[A-Z0-9]+))?",
    category_slug: "cash-out-agent",
    priority: 190,
    options: {"counterparty": "Agent {agent}", "description": "Agent cash-out {agent} ({ref})", "tags": ["cashout"]},
  },
  {
    key: "tb_p2p_out_en",
    provider: "telebirr",
    name: "Send to a person (English)",
    action: "transaction",
    direction: "out",
    pattern: "transferred\\s+(?:ETB|Qarshii)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+to\\s+(?<counterparty>.+?)\\s*\\((?<phone>[^)]+)\\)\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.[\\s\\S]*?transaction number is\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?service fee is\\s+(?:ETB|Qarshii)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+and\\s+15% VAT[^.]*?(?:ETB|Qarshii)\\s*(?<fee2>[\\d,]+\\.\\d{2})[\\s\\S]*?balance is\\s+(?:ETB|Qarshii)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "larger-sends",
    priority: 200,
    options: {"small_max": 150, "small_category": "small-sends", "description": "Sent to {counterparty} ({phone}) · {ref}"},
  },
  {
    key: "tb_p2p_out_om",
    provider: "telebirr",
    name: "Send to a person (Oromo)",
    action: "transaction",
    direction: "out",
    pattern: "Gara\\s+(?<counterparty>.+?)\\s*\\((?<phone>[^)]+)\\)tti\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+gaafa guyyaa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+ergitanii jirtu\\.[\\s\\S]*?Lakkoofsi sochii maallaqaa keessan\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Kaffaltiin tajaajilla\\s*\\(VAT 15% dabalatee\\)\\s+(?:Qarshii|ETB)\\s*(?<fee>[\\d,]+\\.\\d{2})\\s+dha\\.[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "larger-sends",
    priority: 210,
    options: {"small_max": 150, "small_category": "small-sends", "description": "Sent to {counterparty} ({phone}) · {ref}"},
  },
  {
    key: "tb_p2p_in_om",
    provider: "telebirr",
    name: "Money from a person (Oromo)",
    action: "transaction",
    direction: "in",
    pattern: "(?:Kabajamoo\\s+\\S+\\s+)?(?<counterparty>.+?)\\s+irraa\\s+(?:Qarshii|ETB)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+gaafa guyyaa\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+isiniif ergamee jira\\.[\\s\\S]*?Lakkoofsi sochii maallaqaa keessan\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?Hafteen herregaa amma qabdan\\s+(?:Qarshii|ETB)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "received-from-people",
    priority: 220,
    options: {"counterparty_strip": "^Kabajamoo\\s+\\S+\\s+", "description": "Received from {counterparty} ({ref})"},
  },
  {
    key: "tb_p2p_in_en",
    provider: "telebirr",
    name: "Money from a person (English)",
    action: "transaction",
    direction: "in",
    pattern: "received\\s+(?:ETB|Qarshii)\\s*(?<amount>[\\d,]+\\.\\d{2})\\s+from\\s+(?<counterparty>.+?)(?:\\s*\\([^)]*\\))?\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})[\\s\\S]*?transaction number(?:\\s+is)?\\s+(?<ref>[A-Z0-9]+)[\\s\\S]*?balance is\\s+(?:ETB|Qarshii)\\s*(?<balance>[\\d,]+\\.\\d{2})",
    category_slug: "received-from-people",
    priority: 230,
    options: {"description": "Received from {counterparty} ({ref})"},
  },
  {
    key: "sq_notice",
    provider: "siinqee",
    name: "Security or card reminder",
    action: "ignore",
    direction: null,
    pattern: "የጥንቃቄ መልዕክት|Ergaa Of-eeggannoo|ATM Card is still awaiting",
    category_slug: "uncategorized",
    priority: 10,
    options: {"reason": "Siinqee security/reminder notice"},
  },
  {
    key: "sq_plus_companion",
    provider: "siinqee",
    name: "SIINQEE Plus send notice (merged into the debit)",
    action: "companion",
    direction: null,
    pattern: "You have sent\\s+(?<amount>[\\d,]+\\.\\d{2})\\s+ETB\\s+to\\s+(?<counterparty>\\S+)\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+with a transaction number\\s+(?<ref>[A-Z0-9]+)",
    category_slug: "uncategorized",
    priority: 20,
    options: {},
  },
  {
    key: "sq_debit",
    provider: "siinqee",
    name: "Account debit",
    action: "transaction",
    direction: "out",
    pattern: "account\\s+(?<account>\\S+)\\s+has been\\s+debited\\s+with\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)(?:\\s+Ref:\\s*(?<ref>[A-Z0-9]+))?\\s+on\\s+(?<date>\\d{1,2}-[A-Za-z]{3}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.\\s*Available Balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "debit-unknown-recipient",
    priority: 100,
    options: {"description": "Debit ({ref})", "prefer_header_time": true, "needs_review": true, "ref_patterns": ["generate\\/([A-Za-z0-9]+)"], "ref_transfer": {"match": "U2TB", "provider": "telebirr"}},
  },
  {
    key: "sq_credit",
    provider: "siinqee",
    name: "Account credit",
    action: "transaction",
    direction: "in",
    pattern: "account\\s+(?<account>\\S+)\\s+has been\\s+credited\\s+with\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)(?:\\s+Ref:\\s*(?<ref>[A-Z0-9]+))?\\s+on\\s+(?<date>\\d{1,2}-[A-Za-z]{3}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\.\\s*Available Balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "deposit-unknown-sender",
    priority: 110,
    options: {"description": "Credit ({ref})", "prefer_header_time": true, "needs_review": true, "ref_patterns": ["generate\\/([A-Za-z0-9]+)"], "ref_transfer": {"match": "U2TB", "provider": "telebirr"}},
  },
  {
    key: "cbe_survey",
    provider: "cbe",
    name: "Feedback survey",
    action: "ignore",
    direction: null,
    pattern: "ውድ ደንበኛችን|feedback\\.cbe\\.com\\.et",
    category_slug: "uncategorized",
    priority: 10,
    options: {"reason": "CBE feedback survey", "unless": "credited|debited|transferred|received"},
  },
  {
    key: "cbe_transfer_out",
    provider: "cbe",
    name: "Mobile banking transfer",
    action: "transaction",
    direction: "out",
    pattern: "transferred\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)\\s+from account\\s+(?<source_account>\\S+)\\s+to account\\s+(?<account>\\S+)\\s*\\((?<counterparty>[^)]+)\\)\\.\\s*Service charge of ETB\\s*(?<fee>[\\d,.]+)\\s+and VAT\\(15%\\) of ETB\\s*(?<fee2>[\\d,.]+)\\s+and Disaster Recovery\\(5%\\) of\\s*(?<fee3>[\\d,.]+)[\\s\\S]*?current balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "bank-transfers-people",
    priority: 100,
    options: {"description": "Transfer to {counterparty} ({last4}) · {ref}", "ref_patterns": ["mbreciept\\.cbe\\.com\\.et\\/([A-Za-z0-9_-]+)", "(?:BranchReceipt\\/|\\?id=)(FT[A-Z0-9]+)"]},
  },
  {
    key: "cbe_receive_in",
    provider: "cbe",
    name: "Mobile banking receive",
    action: "transaction",
    direction: "in",
    pattern: "received\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)\\s+from account\\s+(?<account>\\S+)\\s*\\((?<counterparty>[^)]+)\\)\\s+to your account[\\s\\S]*?current balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "received-from-people",
    priority: 110,
    options: {"description": "From {counterparty} ({last4}) · {ref}", "ref_patterns": ["mbreciept\\.cbe\\.com\\.et\\/([A-Za-z0-9_-]+)", "(?:BranchReceipt\\/|\\?id=)(FT[A-Z0-9]+)"]},
  },
  {
    key: "cbe_debit_mb",
    provider: "cbe",
    name: "Mobile banking debit",
    action: "transaction",
    direction: "out",
    pattern: "A debit transaction of\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)\\s+has occurred on your account\\s+(?<account>\\S+)\\.\\s*Service charge of ETB\\s*(?<fee>[\\d,.]+)\\s+and VAT\\(15%\\) of ETB\\s*(?<fee2>[\\d,.]+)\\s+and Disaster Recovery\\(5%\\) of\\s*(?<fee3>[\\d,.]+)[\\s\\S]*?current balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "debit-unknown-recipient",
    priority: 120,
    options: {"description": "CBE debit ({ref})", "needs_review": true, "ref_patterns": ["mbreciept\\.cbe\\.com\\.et\\/([A-Za-z0-9_-]+)", "(?:BranchReceipt\\/|\\?id=)(FT[A-Z0-9]+)"]},
  },
  {
    key: "cbe_debit_core",
    provider: "cbe",
    name: "Branch or ATM debit",
    action: "transaction",
    direction: "out",
    pattern: "Account\\s+(?<account>\\S+)\\s+has been debited with\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)(?:\\s+including Service charge\\s*ETB\\s*(?<fee>[\\d,.]+)\\s+ETB\\s*(?<fee2>[\\d,.]+)\\s+and VAT\\(15%\\)\\s*(?:ETB\\s*(?<fee3>[\\d,.]+))?)?[\\s\\S]*?Current Balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "debit-unknown-recipient",
    priority: 130,
    options: {"description": "CBE debit ({ref})", "needs_review": true, "amount_includes_fee": true, "ref_hash": "values", "ref_patterns": ["(?:BranchReceipt\\/|\\?id=)(FT[A-Z0-9]+)", "mbreciept\\.cbe\\.com\\.et\\/([A-Za-z0-9_-]+)"]},
  },
  {
    key: "cbe_credit_core",
    provider: "cbe",
    name: "Branch credit",
    action: "transaction",
    direction: "in",
    pattern: "Account\\s+(?<account>\\S+)\\s+has been credited with\\s+ETB\\s*(?<amount>[\\d,]+(?:\\.\\d{1,2})?)[\\s\\S]*?Current Balance is\\s+ETB\\s*(?<balance>[\\d,]+(?:\\.\\d{1,2})?)",
    category_slug: "deposit-unknown-sender",
    priority: 140,
    options: {"description": "CBE deposit ({ref})", "needs_review": true, "ref_hash": "values", "ref_patterns": ["(?:BranchReceipt\\/|\\?id=)(FT[A-Z0-9]+)", "mbreciept\\.cbe\\.com\\.et\\/([A-Za-z0-9_-]+)"]},
  },
];

const NUMBER = "[\\d,]+(?:\\.\\d{1,2})?";
const DATE =
  "(?:\\d{1,2}\\/\\d{1,2}\\/\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}-[A-Za-z]{3}-\\d{4})(?:\\s+\\d{1,2}:\\d{2}(?::\\d{2})?)?";

const PLACEHOLDERS: Record<string, string> = {
  amount: NUMBER,
  fee: NUMBER,
  vat: NUMBER,
  balance: NUMBER,
  ref: "[A-Za-z0-9]+",
  date: DATE,
  account: "[0-9*Xx]+",
  phone: "[+0-9*]+",
  counterparty: ".+?",
  "*": "[\\s\\S]*?",
};

export const SMS_PLACEHOLDERS = Object.keys(PLACEHOLDERS).map((name) => `{${name}}`);

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Turn "You paid ETB {amount} to {counterparty} on {date}." into a pattern. */
export function templateToPattern(template: string): string {
  const parts = template.trim().replace(/\s+/g, " ").split(/(\{[a-z*]+\})/);
  const used = new Map<string, number>();
  return parts
    .map((part, index) => {
      const name = /^\{([a-z*]+)\}$/.exec(part)?.[1];
      if (!name || !(name in PLACEHOLDERS)) return escapeRegex(part).replace(/ /g, "\\s+");
      // A lazy match needs something after it, otherwise it stops after one character.
      const last = parts.slice(index + 1).join("") === "";
      const source = name === "counterparty" && last ? ".+" : PLACEHOLDERS[name];
      if (name === "*") return source;
      // VAT is part of the fee; repeated fees become fee2, fee3.
      const group = name === "vat" ? "fee" : name;
      const count = (used.get(group) ?? 0) + 1;
      used.set(group, count);
      if (group === "fee") return `(?<fee${count > 1 ? count : ""}>${source})`;
      return count > 1 ? `(?:${source})` : `(?<${group}>${source})`;
    })
    .join("");
}

/** Best guess at a template from a real message, for the user to adjust. */
export function suggestTemplate(sample: string): string {
  let text = sample.trim().replace(/\s+/g, " ");
  text = text.replace(/https?:\/\/\S+/g, "{*}");
  text = text.replace(new RegExp(DATE, "g"), "{date}");
  text = text.replace(/(balance[^0-9{]{0,40}?)\d[\d,]*(\.\d{1,2})?/i, "$1{balance}");
  text = text.replace(/((?:service (?:fee|charge))[^0-9{]{0,30}?)\d[\d,]*(\.\d{1,2})?/i, "$1{fee}");
  text = text.replace(/(VAT[^.{]{0,16}?(?:ETB|Qarshii|Birr)\s*)\d[\d,]*(\.\d{1,2})?/i, "$1{vat}");
  text = text.replace(/((?:ETB|Qarshii|Birr)\s*)\d[\d,]*(\.\d{1,2})?/i, "$1{amount}");
  if (!text.includes("{amount}")) text = text.replace(/\d[\d,]*\.\d{2}(?=\s*(?:ETB|Birr))/i, "{amount}");
  text = text.replace(/((?:transaction (?:number|no\.?)(?: is)?|Ref:?)\s*)(?=[A-Z0-9]*\d)[A-Z0-9]{6,}/i, "$1{ref}");
  return text;
}
