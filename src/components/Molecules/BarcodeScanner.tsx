import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { ScanBarcode, X } from "lucide-react";
import styles from "./BarcodeScanner.module.scss";

interface BarcodeScannerProps {
   onScan: (barcode: string) => void;
   isScanning: boolean;
   setIsScanning: (value: boolean) => void;
}

type Cameras = Awaited<ReturnType<typeof Html5Qrcode.getCameras>>;
type Torch = { apply(value: boolean): Promise<void> };

const formatsToSupport = [
   Html5QrcodeSupportedFormats.EAN_13,
   Html5QrcodeSupportedFormats.UPC_A,
   Html5QrcodeSupportedFormats.EAN_8,
   Html5QrcodeSupportedFormats.CODE_128,
   Html5QrcodeSupportedFormats.QR_CODE,
];

function ScannerDialog({ onScan, onClose }: { onScan: BarcodeScannerProps["onScan"]; onClose: () => void }) {
   const readerId = useId();
   const [cameras, setCameras] = useState<Cameras>([]);
   const [selectedCamera, setSelectedCamera] = useState("");
   const [activeCamera, setActiveCamera] = useState("");
   const [requesting, setRequesting] = useState(false);
   const [error, setError] = useState("");
   const [torch, setTorch] = useState<Torch>();
   const [torchOn, setTorchOn] = useState(false);
   const callbacks = useRef({ onScan, onClose });
   const previousStop = useRef(Promise.resolve());

   useEffect(() => {
      callbacks.current = { onScan, onClose };
   }, [onScan, onClose]);

   useEffect(() => {
      if (!activeCamera) return;
      let closed = false;
      let scanner: Html5Qrcode | undefined;

      // The decoder works without the scanner widget's persistent camera preferences.
      const start = previousStop.current.then(async () => {
         if (closed) return;
         scanner = new Html5Qrcode(readerId, { formatsToSupport, verbose: false });
         await scanner.start(activeCamera, {
            fps: 20,
            aspectRatio: 2,
            disableFlip: true,
            qrbox: (width, height) => {
               const edge = Math.min(width, height);
               return { width: Math.floor(edge * 0.8), height: Math.floor(edge * 0.4) };
            },
         }, (barcode) => {
            if (closed) return;
            closed = true;
            callbacks.current.onClose();
            callbacks.current.onScan(barcode);
         }, undefined);

         if (!closed && typeof MediaStreamTrack.prototype.getCapabilities === "function") {
            const feature = scanner.getRunningTrackCameraCapabilities().torchFeature();
            if (feature.isSupported()) setTorch(feature);
         }
      }).catch(() => {
         if (!closed) {
            setError("Could not start the selected camera.");
            setActiveCamera("");
         }
      });

      return () => {
         closed = true;
         previousStop.current = start.then(async () => {
            if (scanner?.isScanning) await scanner.stop();
         }).catch(() => {});
      };
   }, [activeCamera, readerId]);

   async function requestCameras() {
      setRequesting(true);
      setError("");
      try {
         const devices = await Html5Qrcode.getCameras();
         setCameras(devices);
         setSelectedCamera(devices[0]?.id ?? "");
         if (devices.length === 0) setError("No camera is available.");
      } catch {
         setError("Camera access is unavailable. Check your browser permissions and try again.");
      } finally {
         setRequesting(false);
      }
   }

   async function toggleTorch() {
      if (!torch) return;
      try {
         await torch.apply(!torchOn);
         setTorchOn(!torchOn);
      } catch {
         setError("Could not adjust the camera light.");
      }
   }

   return (
      <div className={styles.scannerModal}>
         <div className={styles.scannerOverlay} onClick={onClose} />
         <div className={styles.scannerContent} role="dialog" aria-modal="true" aria-label="Scan Barcode">
            <div className={styles.scannerHeader}>
               <h3>Scan Barcode</h3>
               <button onClick={onClose} className={styles.closeButton} aria-label="Close scanner" type="button">
                  <X size={24} />
               </button>
            </div>
            <div id={readerId} className={styles.reader} />
            <div className={styles.cameraControls}>
               {activeCamera ? (
                  <>
                     <button type="button" onClick={() => {
                        setTorch(undefined);
                        setTorchOn(false);
                        setActiveCamera("");
                     }}>Stop camera</button>
                     {torch && <button type="button" aria-pressed={torchOn} onClick={toggleTorch}>Camera light</button>}
                  </>
               ) : cameras.length ? (
                  <>
                     <label htmlFor={`${readerId}-camera`}>Camera</label>
                     <select id={`${readerId}-camera`} value={selectedCamera} onChange={(event) => setSelectedCamera(event.target.value)}>
                        {cameras.map(({ id, label }, index) => <option key={id} value={id}>{label || `Camera ${index + 1}`}</option>)}
                     </select>
                     <button type="button" onClick={() => { setError(""); setActiveCamera(selectedCamera); }}>Start camera</button>
                  </>
               ) : (
                  <button type="button" disabled={requesting} onClick={requestCameras}>Request camera access</button>
               )}
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            {activeCamera && <p className={styles.instruction}>Position the barcode within the frame</p>}
         </div>
      </div>
   );
}

export default function BarcodeScanner({ onScan, isScanning, setIsScanning }: BarcodeScannerProps) {
   return (
      <>
         <button
            className={styles.scanIconButton}
            onClick={() => setIsScanning(true)}
            title="Scan barcode to auto-fill product data"
            type="button"
            aria-label="Scan barcode"
         >
            <ScanBarcode size={24} />
         </button>

         {isScanning && <ScannerDialog onScan={onScan} onClose={() => setIsScanning(false)} />}
      </>
   );
}
