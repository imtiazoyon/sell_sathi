package com.salessathi.frontend.nativeapp.ui

import java.util.UUID

/** Same operation and payload retain their idempotency key after an uncertain response. */
class RequestKey {
    private var fingerprint: String? = null
    private var key: String? = null
    fun get(value: String): String {
        if (value != fingerprint) {
            fingerprint = value
            key = UUID.randomUUID().toString()
        }
        return key!!
    }
    fun clear() { fingerprint = null; key = null }
}
