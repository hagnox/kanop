// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** Fields of an account being created, by self-registration or by an administrator. A null password means none. */
public interface NewAccount {

    String username();

    String email();

    String firstName();

    String lastName();

    String password();
}
