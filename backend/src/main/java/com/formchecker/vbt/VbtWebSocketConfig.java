package com.formchecker.vbt;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class VbtWebSocketConfig implements WebSocketConfigurer {

    private final VbtWebSocketHandler vbtWebSocketHandler;

    public VbtWebSocketConfig(VbtWebSocketHandler vbtWebSocketHandler) {
        this.vbtWebSocketHandler = vbtWebSocketHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // setAllowedOrigins("*") is fine for local development against a static HTML
        // file served from a different origin; restrict this before deploying.
        registry.addHandler(vbtWebSocketHandler, "/ws/vbt").setAllowedOrigins("*");
    }
}
