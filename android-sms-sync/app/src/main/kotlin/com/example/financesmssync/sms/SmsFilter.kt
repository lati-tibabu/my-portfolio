package com.example.financesmssync.sms

enum class BankProvider(val key: String, val label: String) {
  TELEBIRR("telebirr", "telebirr"),
  CBE("cbe", "CBE"),
  SIINQEE("siinqee", "Siinqee"),
}

object SmsFilter {
  /**
   * Detect whether an SMS belongs to telebirr, CBE, or Siinqee Bank.
   * Returns null for unrelated messages.
   */
  fun detectProvider(sender: String, body: String): BankProvider? {
    val s = sender.lowercase()
    val b = body.lowercase()

    // Check Siinqee first because SIINQEE Plus messages mention "Telebirr" in the recipient
    if (
      s.contains("siinqee") ||
      s.contains("8445") ||
      b.contains("siinqee bank") ||
      b.contains("siinqee plus") ||
      b.contains("siinqeebank") ||
      b.contains("ሲንቄ ባንክ") ||
      b.contains("baankiin siinqee")
    ) {
      return BankProvider.SIINQEE
    }

    if (
      s.contains("telebirr") ||
      s == "127" ||
      b.contains("telebirr") ||
      b.contains("teeleebirrii") ||
      b.contains("itiyoo telekoom") ||
      b.contains("ethio telecom")
    ) {
      return BankProvider.TELEBIRR
    }

    if (
      s.contains("cbe") ||
      b.contains("banking with cbe") ||
      b.contains("mbreciept.cbe.com.et") ||
      b.contains("apps.cbe.com.et") ||
      b.contains("feedback.cbe.com.et") ||
      b.contains("ኢትዮጵያ ንግድ ባንክ")
    ) {
      return BankProvider.CBE
    }

    return null
  }

  /**
   * Quick client-side skip for obvious promotional / security / error messages
   * so we avoid waking up the network unnecessarily. Server also validates.
   */
  fun isObviousNonTransaction(body: String): Boolean {
    val b = body.lowercase()
    if (b.contains("dhiifama, lakkoofsi iccitii")) return true
    if (b.contains("card number is created")) return true
    if (b.contains("atm card is still awaiting")) return true
    if (b.contains("የጥንቃቄ መልዕክት")) return true
    if (b.contains("ergaa of-eeggannoo")) return true
    if (b.contains("feedback.cbe.com.et") && !b.contains("credited") && !b.contains("debited")) return true
    return false
  }
}
