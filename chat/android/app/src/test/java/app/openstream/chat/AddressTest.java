package app.openstream.chat;

import static org.junit.Assert.*;
import org.junit.Test;

public class AddressTest {
    @Test public void acceptsAddressesAndInvites() {
        assertEquals("https://chat.example.com", Address.parse(" Chat.Example.com:443 ").origin);
        assertEquals("/invite/ab-1_", Address.parse("https://chat.example.com/invite/ab-1_").path);
        assertEquals("http://localhost:4790", Address.parse("localhost:4790").origin);
    }
    @Test public void refusesUnsafeAddresses() {
        for (String s : new String[]{"", "http://chat.example.com", "javascript:alert(1)", "file:///x", "https://a:b@c.com", "http://localhost.evil.com"})
            assertThrows(s, IllegalArgumentException.class, () -> Address.parse(s));
    }
    @Test public void matchesOnlyTheSameServer() {
        String o = "https://chat.example.com";
        assertTrue(Address.same(o, o + "/api/files/x?download"));
        for (String s : new String[]{"https://chat.example.com.evil.com/", "https://chat.example.com:8443/", "http://chat.example.com/", "about:blank", "https://chat.example.com@evil.com/"}) assertFalse(s, Address.same(o, s));
        assertFalse(Address.same("", "https://x.com"));
    }
}
