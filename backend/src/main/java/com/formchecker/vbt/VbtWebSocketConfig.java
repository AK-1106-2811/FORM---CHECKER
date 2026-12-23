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
        registry.addHandler(vbtWebSocketHandler, "/ws/vbt");
    }
}
