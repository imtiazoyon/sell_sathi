package com.salessathi.frontend.online.domain;

import java.math.BigDecimal;

/** Existing online input bounds shared by product and order screens. */
public final class OnlineInputs {
  private OnlineInputs() {}

  public static final class ProductValues {
    public final int pricePaisa, stock;

    private ProductValues(int pricePaisa, int stock) {
      this.pricePaisa = pricePaisa;
      this.stock = stock;
    }
  }

  public static ProductValues product(String name, String taka, String stock) {
    int price = new BigDecimal(taka).movePointRight(2).intValueExact();
    int units = Integer.parseInt(stock);
    if (price < 0 || price > 100000000 || units < 0 || units > 1000000 || name.length() > 160)
      throw new IllegalArgumentException();
    return new ProductValues(price, units);
  }

  public static int orderQuantity(String customer, String text) {
    int quantity = Integer.parseInt(text);
    if (quantity < 1 || quantity > 1000 || customer.length() > 160)
      throw new IllegalArgumentException();
    return quantity;
  }
}
