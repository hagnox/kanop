// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * Short readable references of planning items: S7 (sprint number), R2 (release rank), KAN-12 (story uid), KAN-T34
 * (task uid).
 */
public final class References {

    private References() {
    }

    public static String sprint(int number) {
        return "S" + number;
    }

    public static String release(int orderNumber) {
        return "R" + orderNumber;
    }

    public static String story(String projectKey, int uid) {
        return projectKey + "-" + uid;
    }

    public static String task(String projectKey, int uid) {
        return projectKey + "-T" + uid;
    }
}
