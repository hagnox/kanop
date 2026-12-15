// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.function.ObjIntConsumer;
import org.springframework.stereotype.Component;

@Component
public class RankingService {

    public <T> List<T> moved(List<T> ordered, T item, int rank) {
        List<T> result = without(ordered, item);
        result.add(Math.max(1, Math.min(rank, result.size() + 1)) - 1, item);
        return result;
    }

    public <T> List<T> without(List<T> ordered, T item) {
        List<T> result = new ArrayList<>(ordered);
        result.removeIf(candidate -> candidate == item);
        return result;
    }

    public <T> void assign(List<T> ordered, ObjIntConsumer<T> setter) {
        for (int index = 0; index < ordered.size(); index++) {
            setter.accept(ordered.get(index), index + 1);
        }
    }
}
