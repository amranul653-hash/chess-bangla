package com.chessbangla.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "BluetoothChess",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH,
                Manifest.permission.BLUETOOTH_ADMIN,
                Manifest.permission.ACCESS_FINE_LOCATION,
            }
        ),
        @Permission(
            alias = "bluetooth12",
            strings = {
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_ADVERTISE,
            }
        ),
    }
)
public class BluetoothChessPlugin extends Plugin {

    private static final String SERVICE_NAME = "ChessBangla1v1";
    private static final UUID APP_UUID = UUID.fromString("8ce255c0-200a-11e0-ac64-0800200c9a66");

    private BluetoothAdapter bluetoothAdapter;
    private AcceptThread acceptThread;
    private ConnectThread connectThread;
    private ConnectedThread connectedThread;
    private BroadcastReceiver discoveryReceiver;
    private final ExecutorService writeExecutor = Executors.newSingleThreadExecutor();
    private String pendingAction = null;

    @Override
    public void load() {
        bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
    }

    @Override
    protected void handleOnDestroy() {
        unregisterDiscoveryReceiver();
        closeConnections();
        writeExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    private String getRequiredPermissionAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "bluetooth12" : "bluetooth";
    }

    private boolean hasBluetoothPermissions() {
        return getPermissionState(getRequiredPermissionAlias()) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void checkAvailability(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", bluetoothAdapter != null);
        ret.put("enabled", bluetoothAdapter != null && bluetoothAdapter.isEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void startHost(PluginCall call) {
        if (bluetoothAdapter == null) {
            call.reject("BLUETOOTH_UNSUPPORTED");
            return;
        }
        if (!hasBluetoothPermissions()) {
            pendingAction = "startHost";
            requestPermissionForAlias(getRequiredPermissionAlias(), call, "handlePermissionResult");
            return;
        }
        performStartHost(call);
    }

    @PluginMethod
    public void scanDevices(PluginCall call) {
        if (bluetoothAdapter == null) {
            call.reject("BLUETOOTH_UNSUPPORTED");
            return;
        }
        if (!hasBluetoothPermissions()) {
            pendingAction = "scanDevices";
            requestPermissionForAlias(getRequiredPermissionAlias(), call, "handlePermissionResult");
            return;
        }
        performScanDevices(call);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void stopScan(PluginCall call) {
        if (bluetoothAdapter != null && hasBluetoothPermissions() && bluetoothAdapter.isDiscovering()) {
            bluetoothAdapter.cancelDiscovery();
        }
        unregisterDiscoveryReceiver();
        call.resolve();
    }

    @PluginMethod
    public void connectToDevice(PluginCall call) {
        if (bluetoothAdapter == null) {
            call.reject("BLUETOOTH_UNSUPPORTED");
            return;
        }
        String address = call.getString("address");
        if (address == null || address.trim().isEmpty()) {
            call.reject("INVALID_ADDRESS");
            return;
        }
        if (!hasBluetoothPermissions()) {
            pendingAction = "connectToDevice";
            requestPermissionForAlias(getRequiredPermissionAlias(), call, "handlePermissionResult");
            return;
        }
        performConnectToDevice(call, address.trim());
    }

    @PluginMethod
    public void sendMessage(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("MISSING_DATA");
            return;
        }
        ConnectedThread active = connectedThread;
        if (active == null) {
            call.reject("NOT_CONNECTED");
            return;
        }
        writeExecutor.execute(() -> {
            try {
                active.writeLine(data);
                call.resolve();
            } catch (IOException e) {
                call.reject("BLUETOOTH_SEND_FAILED", e);
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        unregisterDiscoveryReceiver();
        closeConnections();
        call.resolve();
    }

    @PermissionCallback
    private void handlePermissionResult(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            pendingAction = null;
            call.reject("BLUETOOTH_PERMISSION_DENIED");
            return;
        }
        String action = pendingAction;
        pendingAction = null;
        if ("startHost".equals(action)) {
            performStartHost(call);
        } else if ("scanDevices".equals(action)) {
            performScanDevices(call);
        } else if ("connectToDevice".equals(action)) {
            String address = call.getString("address", "");
            performConnectToDevice(call, address.trim());
        } else {
            call.resolve();
        }
    }

    @ActivityCallback
    private void handleEnableBluetoothResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK && (bluetoothAdapter == null || !bluetoothAdapter.isEnabled())) {
            pendingAction = null;
            call.reject("BLUETOOTH_DISABLED");
            return;
        }
        String action = pendingAction;
        pendingAction = null;
        if ("startHost".equals(action)) {
            performStartHost(call);
        } else if ("scanDevices".equals(action)) {
            performScanDevices(call);
        } else if ("connectToDevice".equals(action)) {
            String address = call.getString("address", "");
            performConnectToDevice(call, address.trim());
        } else {
            call.resolve();
        }
    }

    @SuppressLint("MissingPermission")
    private void performStartHost(PluginCall call) {
        if (!bluetoothAdapter.isEnabled()) {
            pendingAction = "startHost";
            Intent enableIntent = new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE);
            startActivityForResult(call, enableIntent, "handleEnableBluetoothResult");
            return;
        }

        closeConnections();
        acceptThread = new AcceptThread();
        acceptThread.start();

        boolean makeDiscoverable = Boolean.TRUE.equals(call.getBoolean("makeDiscoverable", true));
        if (makeDiscoverable) {
            try {
                Intent discIntent = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
                discIntent.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 120);
                getActivity().startActivity(discIntent);
            } catch (Exception ignored) {
                // Discoverable prompt is best-effort; already-paired devices still connect
            }
        }

        JSObject ret = new JSObject();
        ret.put("listening", true);
        ret.put("deviceName", safeAdapterName());
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private void performScanDevices(PluginCall call) {
        if (!bluetoothAdapter.isEnabled()) {
            pendingAction = "scanDevices";
            Intent enableIntent = new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE);
            startActivityForResult(call, enableIntent, "handleEnableBluetoothResult");
            return;
        }

        JSArray bondedArr = new JSArray();
        Set<BluetoothDevice> bonded = bluetoothAdapter.getBondedDevices();
        if (bonded != null) {
            for (BluetoothDevice d : bonded) {
                JSObject obj = new JSObject();
                obj.put("name", d.getName() != null ? d.getName() : "Paired Device");
                obj.put("address", d.getAddress());
                obj.put("bonded", true);
                bondedArr.put(obj);
            }
        }

        unregisterDiscoveryReceiver();
        discoveryReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device != null && device.getAddress() != null) {
                        JSObject found = new JSObject();
                        String devName = device.getName();
                        found.put("name", devName != null && !devName.isEmpty() ? devName : "Nearby Phone");
                        found.put("address", device.getAddress());
                        found.put("bonded", device.getBondState() == BluetoothDevice.BOND_BONDED);
                        notifyListeners("btDeviceFound", found);
                    }
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    notifyListeners("btScanFinished", new JSObject());
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        getContext().registerReceiver(discoveryReceiver, filter);

        if (bluetoothAdapter.isDiscovering()) {
            bluetoothAdapter.cancelDiscovery();
        }
        boolean started = bluetoothAdapter.startDiscovery();

        JSObject ret = new JSObject();
        ret.put("bonded", bondedArr);
        ret.put("discovering", started);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private void performConnectToDevice(PluginCall call, String address) {
        if (!bluetoothAdapter.isEnabled()) {
            pendingAction = "connectToDevice";
            Intent enableIntent = new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE);
            startActivityForResult(call, enableIntent, "handleEnableBluetoothResult");
            return;
        }

        if (bluetoothAdapter.isDiscovering()) {
            bluetoothAdapter.cancelDiscovery();
        }
        unregisterDiscoveryReceiver();
        closeConnections();

        BluetoothDevice device;
        try {
            device = bluetoothAdapter.getRemoteDevice(address);
        } catch (IllegalArgumentException e) {
            call.reject("INVALID_ADDRESS", e);
            return;
        }

        connectThread = new ConnectThread(device, call);
        connectThread.start();
    }

    @SuppressLint("MissingPermission")
    private String safeAdapterName() {
        try {
            String name = bluetoothAdapter != null ? bluetoothAdapter.getName() : null;
            return (name != null && !name.trim().isEmpty()) ? name : "Android";
        } catch (Exception e) {
            return "Android";
        }
    }

    private void unregisterDiscoveryReceiver() {
        if (discoveryReceiver != null) {
            try {
                getContext().unregisterReceiver(discoveryReceiver);
            } catch (Exception ignored) {
            }
            discoveryReceiver = null;
        }
    }

    private synchronized void startConnectedSession(BluetoothSocket socket, BluetoothDevice device) {
        if (acceptThread != null) {
            acceptThread.cancel();
            acceptThread = null;
        }
        if (connectedThread != null) {
            connectedThread.cancel();
            connectedThread = null;
        }
        connectedThread = new ConnectedThread(socket);
        connectedThread.start();

        JSObject info = new JSObject();
        @SuppressLint("MissingPermission")
        String devName = device != null && device.getName() != null ? device.getName() : "Friend";
        info.put("deviceName", devName);
        info.put("deviceAddress", device != null ? device.getAddress() : "");
        notifyListeners("btConnected", info);
    }

    private synchronized void closeConnections() {
        if (connectThread != null) {
            connectThread.cancel();
            connectThread = null;
        }
        if (connectedThread != null) {
            connectedThread.cancel();
            connectedThread = null;
        }
        if (acceptThread != null) {
            acceptThread.cancel();
            acceptThread = null;
        }
    }

    private class AcceptThread extends Thread {
        private final BluetoothServerSocket serverSocket;

        @SuppressLint("MissingPermission")
        AcceptThread() {
            BluetoothServerSocket tmp = null;
            try {
                tmp = bluetoothAdapter.listenUsingRfcommWithServiceRecord(SERVICE_NAME, APP_UUID);
            } catch (IOException ignored) {
            }
            serverSocket = tmp;
        }

        @Override
        public void run() {
            if (serverSocket == null) return;
            while (!isInterrupted()) {
                BluetoothSocket socket;
                try {
                    socket = serverSocket.accept();
                } catch (IOException e) {
                    break;
                }
                if (socket != null) {
                    startConnectedSession(socket, socket.getRemoteDevice());
                    cancel();
                    break;
                }
            }
        }

        void cancel() {
            try {
                if (serverSocket != null) serverSocket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private class ConnectThread extends Thread {
        private final BluetoothSocket socket;
        private final BluetoothDevice device;
        private final PluginCall call;

        @SuppressLint("MissingPermission")
        ConnectThread(BluetoothDevice device, PluginCall call) {
            this.device = device;
            this.call = call;
            BluetoothSocket tmp = null;
            try {
                tmp = device.createRfcommSocketToServiceRecord(APP_UUID);
            } catch (IOException ignored) {
            }
            socket = tmp;
        }

        @SuppressLint("MissingPermission")
        @Override
        public void run() {
            if (socket == null) {
                call.reject("BLUETOOTH_SOCKET_ERROR");
                return;
            }
            try {
                socket.connect();
            } catch (IOException connectException) {
                try {
                    socket.close();
                } catch (IOException ignored) {
                }
                call.reject("BLUETOOTH_CONNECT_FAILED", connectException);
                return;
            }

            startConnectedSession(socket, device);

            JSObject ret = new JSObject();
            ret.put("connected", true);
            ret.put("deviceName", device.getName() != null ? device.getName() : "Friend");
            ret.put("deviceAddress", device.getAddress());
            call.resolve(ret);
        }

        void cancel() {
            try {
                if (socket != null) socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private class ConnectedThread extends Thread {
        private final BluetoothSocket socket;
        private final OutputStream outStream;
        private final BufferedReader reader;
        private volatile boolean intentionallyClosed = false;

        ConnectedThread(BluetoothSocket socket) {
            this.socket = socket;
            OutputStream tmpOut = null;
            BufferedReader tmpReader = null;
            try {
                tmpOut = socket.getOutputStream();
                tmpReader = new BufferedReader(
                    new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)
                );
            } catch (IOException ignored) {
            }
            this.outStream = tmpOut;
            this.reader = tmpReader;
        }

        @Override
        public void run() {
            if (reader == null) return;
            try {
                String line;
                while ((line = reader.readLine()) != null) {
                    if (!line.isEmpty()) {
                        JSObject payload = new JSObject();
                        payload.put("data", line);
                        notifyListeners("btMessage", payload);
                    }
                }
                if (!intentionallyClosed && connectedThread == this) {
                    JSObject disc = new JSObject();
                    disc.put("reason", "connection_closed");
                    notifyListeners("btDisconnected", disc);
                }
            } catch (IOException e) {
                if (!intentionallyClosed && connectedThread == this) {
                    JSObject disc = new JSObject();
                    disc.put("reason", "connection_lost");
                    notifyListeners("btDisconnected", disc);
                }
            } finally {
                if (connectedThread == this) {
                    connectedThread = null;
                }
                cancel();
            }
        }

        synchronized void writeLine(String data) throws IOException {
            if (outStream == null) throw new IOException("Stream closed");
            byte[] bytes = (data + "\n").getBytes(StandardCharsets.UTF_8);
            outStream.write(bytes);
            outStream.flush();
        }

        void cancel() {
            intentionallyClosed = true;
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }
}
