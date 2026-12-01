
export function getRoomMetrics(room, metrics) {
  return metrics.map(metric => {

    if (metric.id === "pm25") {
      return { ...metric, value: room.pm25 };
    }

    if (metric.id === "co2") {
      return { ...metric, value: room.co2 };
    }

    return {
      ...metric,
      value: room.id === "living"
        ? metric.value
        : null
    };
  });
}
