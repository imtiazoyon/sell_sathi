package com.salessathi.frontend.nativeapp.ui;
import java.util.UUID;
/** Same operation and payload retain their idempotency key after an uncertain response. */
final class RequestKey {
    private String fingerprint,key;
    String get(String value){if(!value.equals(fingerprint)){fingerprint=value;key=UUID.randomUUID().toString();}return key;}
    void clear(){fingerprint=null;key=null;}
}
