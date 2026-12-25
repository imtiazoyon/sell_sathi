package com.salessathi.frontend.online.data;

import java.util.function.LongSupplier;

/** Composition root for one online Activity. All features share exactly one session. */
public final class CloudServices {
  public final AuthSession auth;
  public final ShopRepository shops;
  public final ProductRepository products;
  public final OrderRepository orders;
  public final AgentRepository agent;
  public final MessengerRepository messenger;
  public final ProductPhotoRepository photos;

  public CloudServices() {
    this(new SupabaseTransport(), System::currentTimeMillis);
  }

  CloudServices(CloudTransport transport, LongSupplier clock) {
    auth = new AuthSession(transport, clock);
    RpcClient rpc = new RpcClient(transport, auth);
    shops = new ShopRepository(rpc);
    products = new ProductRepository(rpc);
    orders = new OrderRepository(rpc);
    agent = new AgentRepository(rpc);
    messenger = new MessengerRepository(rpc);
    photos = new ProductPhotoRepository(transport, auth);
  }
}
