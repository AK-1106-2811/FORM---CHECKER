package com.formchecker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class FormCheckerApplication {

    public static void main(String[] args) {
        SpringApplication.run(FormCheckerApplication.class, args);
    }
}
