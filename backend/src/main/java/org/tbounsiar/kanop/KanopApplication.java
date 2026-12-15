// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class KanopApplication {

	public static void main(String[] args) {
		SpringApplication.run(KanopApplication.class, args);
	}

}
