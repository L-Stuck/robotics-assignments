#include "cv_control.h"

#include <opencv2/imgproc.hpp>
#include <opencv2/core/types_c.h>

using namespace cv;
using namespace std;

// Parameters for Visual Servoing
float f;					// Focal length in pixel
float img_width;			// width of image sensor in pixel
float img_height;			// height of image sensor in pixel
float diameter_real;		// real diameter of the circle
float diameter_desired_px;	// desired diameter of the circle in pixels
float dt;					// Time step
float t0;                  // how fast the velocity controller should converge
int   hcd_min_distance;
PrVector3 desired_s_opencvf;

void initVisualServoing(float _f, float _img_width, float _img_height, float _diameter_real, float _diameter_desired_px, float _dt, PrVector3 _desired_s_opencvf)
{
    f = _f;
    img_width = _img_width;
    img_height = _img_height;
    diameter_real = _diameter_real;
    diameter_desired_px = _diameter_desired_px;
    dt = _dt;
    desired_s_opencvf = _desired_s_opencvf;
    t0 = 0.3;   //time constant for controller convergence. Smaller values result in higher velocities. Transforms an error into a velocity
    hcd_min_distance = 2000;
}

/*****************************************************************************************************************/
/* YOUR WORK STARTS HERE!!! */

// ---------------------------------------------------------------------------------------------------------------
// Parameters of the circle detection (task B2a)
// ---------------------------------------------------------------------------------------------------------------

// The Hough accumulator has the same resolution as the image. In our tests this gave the most
// accurate center (error below 1 pixel); with half the resolution small circles were found
// at wrong positions.
const double HOUGH_ACCUMULATOR_RATIO = 1.0;
// Upper threshold of the Canny edge detector that HoughCircles uses internally.
const double HOUGH_EDGE_THRESHOLD = 100.0;
// Number of votes a circle needs. Low enough for small circles (far away) and for circles that are
// partly outside the image, high enough to ignore small blobs.
const double HOUGH_VOTES_THRESHOLD = 20.0;
// Allowed radius as a fraction of the image height: smaller circles are noise,
// larger circles do not fit into the image.
const float MIN_RADIUS_FRACTION = 0.04f;
const float MAX_RADIUS_FRACTION = 0.75f;

// Plausibility check of the detected circle: we look at this many directions around the center.
const int CHECKED_DIRECTIONS = 72;
// In each direction one point inside the circle and one point outside, as fractions of the radius.
const float INNER_POINT_FRACTION = 0.7f;
const float OUTER_POINT_FRACTION = 1.3f;
// Brightness in the backprojection above which a pixel counts as "has the tracked colour".
const int COLOUR_THRESHOLD = 127;
// At least this fraction of the directions must lie inside the image.
const float MIN_VISIBLE_FRACTION = 0.3f;
// At least this fraction of the inner points must have the colour. Lower than 1, so that a circle
// which is partly hidden (for example by a hand) is still accepted.
const float MIN_INNER_FRACTION = 0.6f;
// At least this fraction of the outer points must not have the colour, because a circle ends at its
// border. If the colour continues outside in many directions, we found a part of a bigger shape.
// Not stricter, because a small circle can touch neighbouring shapes after the smoothing in cv_main.
const float MIN_OUTER_FRACTION = 0.65f;

// Weight of the new measurement in the low-pass filter over time (1 = no filtering).
const float NEW_MEASUREMENT_WEIGHT = 0.6f;
// If more than this many images in a row have no circle, the filter starts again from scratch.
const int MAX_IMAGES_WITHOUT_CIRCLE = 5;

// State of the low-pass filter: the circle of the previous image
bool previous_circle_valid = false;
Circle previous_circle;
int images_without_circle = 0;

// Radius of the sphere around the base frame that the end effector may not leave (task B5) [m]
const float WORKSPACE_RADIUS = 0.85f;

/**
* isPlausibleCircle
* Checks if a circle found by the Hough transform really is a filled circle of the tracked colour.
*
* A filled circle has the colour everywhere inside and not outside. So we walk around the center and
* test in every direction a point inside the circle (should have the colour) and a point outside
* (should not have it). Directions whose points are not in the image are skipped, so a circle that is
* partly outside the image is still accepted.
*  - Something in front of the circle only removes colour inside, so we tolerate many missing
*    inner points.
*  - Other shapes (for example the corner of a triangle or a big blob) have colour outside of the
*    circle that the Hough transform put into them, so we tolerate fewer coloured outer points.
*/
bool isPlausibleCircle(Mat &backproject, Circle& crcl)
{
    int visible_directions = 0;
    int coloured_inner_points = 0;
    int empty_outer_points = 0;

    for (int i = 0; i < CHECKED_DIRECTIONS; i++) {
        float angle = 2.0f * (float)CV_PI * i / CHECKED_DIRECTIONS;
        float direction_x = cos(angle);
        float direction_y = sin(angle);

        int inner_x = cvRound(crcl.center.x + INNER_POINT_FRACTION * crcl.radius * direction_x);
        int inner_y = cvRound(crcl.center.y + INNER_POINT_FRACTION * crcl.radius * direction_y);
        int outer_x = cvRound(crcl.center.x + OUTER_POINT_FRACTION * crcl.radius * direction_x);
        int outer_y = cvRound(crcl.center.y + OUTER_POINT_FRACTION * crcl.radius * direction_y);

        bool inner_in_image = inner_x >= 0 && inner_x < backproject.cols && inner_y >= 0 && inner_y < backproject.rows;
        bool outer_in_image = outer_x >= 0 && outer_x < backproject.cols && outer_y >= 0 && outer_y < backproject.rows;
        if (!inner_in_image || !outer_in_image) {
            continue;
        }
        visible_directions++;

        if (backproject.at<uchar>(inner_y, inner_x) > COLOUR_THRESHOLD) {
            coloured_inner_points++;
        }
        if (backproject.at<uchar>(outer_y, outer_x) <= COLOUR_THRESHOLD) {
            empty_outer_points++;
        }
    }

    if (visible_directions < MIN_VISIBLE_FRACTION * CHECKED_DIRECTIONS) {
        return false;
    }
    return coloured_inner_points >= MIN_INNER_FRACTION * visible_directions
           && empty_outer_points >= MIN_OUTER_FRACTION * visible_directions;
}

/**
* findCircleFeature
* Find circles in the image using the OpenCV Hough Circle detector
*
* Input parameters:
*  img: the camera image, you can print text in it with
* 	    putText(img,"Hello World",cvPoint(0,12),FONT_HERSHEY_SIMPLEX,0.5,CV_RGB(0,0,255))
*	    see http://opencv.willowgarage.com/documentation/cpp/drawing_functions.html#cv-puttext
*
*  backproject: grayscale image with high values where the color of the image is like the selected color.
*
* Output:
*  crcl: as a result of this function you should write the center and radius of the detected circle into crcl
*
* Steps to be tolerant to bad camera images:
*  1. The minimum distance between two circles is larger than the image, so HoughCircles
*     returns only the circle with the most votes.
*  2. The radius is limited to a sensible range.
*  3. The detected circle must pass the plausibility check (isPlausibleCircle).
*  4. Center and radius are low-pass filtered over time, so a single noisy image
*     does not make the robot jump.
*  5. If no valid circle is found we return false and the robot does not get a new command.
*/
bool findCircleFeature(Mat& img, Mat &backproject, Circle& crcl)
{
    int min_radius = (int)(MIN_RADIUS_FRACTION * img_height);
    int max_radius = (int)(MAX_RADIUS_FRACTION * img_height);

    // Each detected circle is stored as (center x, center y, radius)
    vector<Vec3f> circles;
    HoughCircles(backproject, circles, HOUGH_GRADIENT, HOUGH_ACCUMULATOR_RATIO, hcd_min_distance,
                 HOUGH_EDGE_THRESHOLD, HOUGH_VOTES_THRESHOLD, min_radius, max_radius);

    bool found = false;
    Circle measured;
    if (!circles.empty()) {
        measured.center.x = circles[0][0];
        measured.center.y = circles[0][1];
        measured.radius = circles[0][2];
        found = isPlausibleCircle(backproject, measured);
    }

    if (!found) {
        images_without_circle++;
        if (images_without_circle > MAX_IMAGES_WITHOUT_CIRCLE) {
            previous_circle_valid = false;
        }
        putText(img, "no circle", Point(5, 12), FONT_HERSHEY_SIMPLEX, 0.4, CV_RGB(255, 0, 0));
        return false;
    }
    images_without_circle = 0;

    // Low-pass filter: mix the new measurement with the circle of the previous image
    if (previous_circle_valid) {
        float w = NEW_MEASUREMENT_WEIGHT;
        crcl.center.x = w * measured.center.x + (1.0f - w) * previous_circle.center.x;
        crcl.center.y = w * measured.center.y + (1.0f - w) * previous_circle.center.y;
        crcl.radius = w * measured.radius + (1.0f - w) * previous_circle.radius;
    } else {
        crcl = measured;
    }
    previous_circle = crcl;
    previous_circle_valid = true;

    // Show the result in the camera image: circle in green, center in red
    circle(img, crcl.center, (int)crcl.radius, CV_RGB(0, 255, 0), 2);
    circle(img, crcl.center, 2, CV_RGB(255, 0, 0), -1);
    char text[100];
    sprintf(text, "u=%.0f v=%.0f d=%.0f", crcl.center.x, crcl.center.y, 2.0f * crcl.radius);
    putText(img, text, Point(5, 12), FONT_HERSHEY_SIMPLEX, 0.4, CV_RGB(0, 255, 0));

    return true;
}

/**
* getImageJacobianCFToFF
* Compute the Image Jacobian to map from
* camera velocity in Camera Frame to feature velocities in Feature Frame
*
* You should use getImageJacobianFFToCF in controlRobot
*
* Input parameters:
*  u and v: the current center of the circle in feature frame [pixels]
*  z: the estimated depth of the circle [meters]
*  f: the focal length [pixels]
*  diameter: the real diameter of the circle [meters]
*
* Output:
*  Jv: assign your image 3x3 Jacobian.
*
* The feature is s = (u, v, d). The pinhole camera gives for a circle at (X, Y, Z) in camera frame:
*    u = f X / Z,   v = f Y / Z,   d = f D / Z        (D = real diameter)
* If the camera moves with the velocity (vx, vy, vz), the circle moves with (-vx, -vy, -vz)
* relative to the camera. Taking the time derivative and inserting this gives
*    du/dt = -f/z vx           + u/z vz
*    dv/dt =          -f/z vy  + v/z vz
*    dd/dt =                     f D / z^2 vz
* Each row is one feature, each column one direction of the camera velocity.
*/
void getImageJacobianCFToFF(PrMatrix3 &Jv, float u, float v, float z, float f, float diameter)
{
    Jv[0][0] = -f / z;
    Jv[0][1] = 0.0f;
    Jv[0][2] = u / z;

    Jv[1][0] = 0.0f;
    Jv[1][1] = -f / z;
    Jv[1][2] = v / z;

    Jv[2][0] = 0.0f;
    Jv[2][1] = 0.0f;
    Jv[2][2] = f * diameter / (z * z);
}

/**
* estimateCircleDepth
* Estimates and returns the depth of the circle
*
* Input parameters:
*  f: the focal length [pixels]
*  diameter: the real diameter of the circle [meters]
*  crcl: the parameters of the detected circle in the image
*
* Output return:
*  depth of the circle wrt the camera [meters]
*
* Similar triangles of the pinhole camera: the real diameter D at the depth z is seen as
* d pixels at the focal length f, so d / f = D / z and therefore z = f D / d.
*/
float estimateCircleDepth(float f, float diameter, Circle &crcl)
{
    float diameter_px = 2.0f * crcl.radius;
    if (diameter_px <= 0.0f) {
        return 0.0f;
    }
    return f * diameter / diameter_px;
}

/**
* transformFromOpenCVFToFF
* Transform a feature vector from openCV frame (origin in upper left corner of the image) to feature frame (origin at the center of the image)
*
* Input parameter:
*  vector_opencvf: feature vector defined in opencv frame
*
* Output:
*  vector_ff: feature vector defined in feature frame
*
* Only the origin moves from the upper left corner to the center of the image.
* The diameter is a length, so it does not change.
*/
void transformFromOpenCVFToFF(PrVector3 vector_opencvf, PrVector3& vector_ff)
{
    vector_ff[0] = vector_opencvf[0] - 0.5f * img_width;
    vector_ff[1] = vector_opencvf[1] - 0.5f * img_height;
    vector_ff[2] = vector_opencvf[2];
}

/**
* transformVelocityFromCFToEEF
* Transform the desired velocity vector from camera frame to end-effector frame
* You can hard code this transformation according to the fixed transformation between the camera and the end effector
* (see the sketch in your assignment)
*
* Input parameter:
*  vector_cf: velocity vector defined in camera frame
*
* Output:
*  vector_eef: velocity vector defined in end-effector frame
*
* In Fig. 2 both z axes point in the same direction, and the camera frame is turned by 90 degrees
* about z: Xc points along Yee, and Yc points against Xee. The columns of the rotation matrix
* are the camera axes written in the end-effector frame:
*            [ 0 -1  0 ]
*   R_ee_c = [ 1  0  0 ]
*            [ 0  0  1 ]
*/
void transformVelocityFromCFToEEF(PrVector3 vector_cf, PrVector3& vector_eef)
{
    vector_eef[0] = -vector_cf[1];
    vector_eef[1] = vector_cf[0];
    vector_eef[2] = vector_cf[2];
}

/**
* transformVelocityFromEEFToBF
* Transform the desired velocity vector from end-effector frame to base frame
* You cannot hard code this transformation because it depends of the current orientation of the end-effector wrt the base
* Make use of the current state of the robot x (the pose of the end-effector in base frame coordinates)
*
* Input parameters:
*  x_current_bf: current state of the robot - pose of the end-effector in base frame coordinates
*  vector_eef: velocity vector defined in end-effector frame
*
* Output:
*  vector_bf: velocity vector defined in base frame
*
* x_current_bf = (x, y, z, w, qx, qy, qz): the last four values are the orientation of the end effector
* as a unit quaternion with the scalar part w first. We turn the quaternion into a rotation matrix R
* and rotate the vector with it. Only the orientation matters for a velocity, not the position.
*/
void transformVelocityFromEEFToBF(PrVector x_current_bf, PrVector3 vector_eef, PrVector3& vector_bf)
{
    float w = x_current_bf[3];
    float qx = x_current_bf[4];
    float qy = x_current_bf[5];
    float qz = x_current_bf[6];

    // Make sure it is a unit quaternion, otherwise R would also scale the vector
    float length = sqrt(w * w + qx * qx + qy * qy + qz * qz);
    if (length > 0.0f) {
        w /= length;
        qx /= length;
        qy /= length;
        qz /= length;
    }

    // Rotation matrix of the end-effector frame in the base frame
    float r00 = 1.0f - 2.0f * (qy * qy + qz * qz);
    float r01 = 2.0f * (qx * qy - w * qz);
    float r02 = 2.0f * (qx * qz + w * qy);
    float r10 = 2.0f * (qx * qy + w * qz);
    float r11 = 1.0f - 2.0f * (qx * qx + qz * qz);
    float r12 = 2.0f * (qy * qz - w * qx);
    float r20 = 2.0f * (qx * qz - w * qy);
    float r21 = 2.0f * (qy * qz + w * qx);
    float r22 = 1.0f - 2.0f * (qx * qx + qy * qy);

    vector_bf[0] = r00 * vector_eef[0] + r01 * vector_eef[1] + r02 * vector_eef[2];
    vector_bf[1] = r10 * vector_eef[0] + r11 * vector_eef[1] + r12 * vector_eef[2];
    vector_bf[2] = r20 * vector_eef[0] + r21 * vector_eef[1] + r22 * vector_eef[2];
}

/*
* controlRobot
* This function computes the command to be send to the robot using Visual Servoing so that the robot tracks the circle
*
* Here you should:
* - compute the error in feature frame
* - compute the circle depth
* - compute the image jacobian from feature frame in camera frame
* - compute the desired ee velocity in feature frame
* - compute the desired ee velocity in camera frame
* - compute the desired ee velocity in ee frame
* - compute the desired ee velocity in base frame
* - compute the step in the direction of the desired ee velocity in base frame
* - form the comand to be sent to the robot (previous pose + computed step)
*
* The function will only be called if findCircleFeature returns true (if a circle is detected in the image)
*
* Input parameters:
*  crcl: the parameters of the detected circle in the image
*  x:	current robot configuration in operational space (7 dof: 3 first values are position, 4 last values is orientation quaternion)
*  img: the camera image for drawing debug text
*
* Output:
*  cmdbuf: should contain the command for the robot controler, for example:
*			"goto 0.0 0.0 90.0 0.0 0.0 0.0"
*/

void controlRobot(Circle& crcl, PrVector &x, Mat& img, char *cmdbuf)
{
    if (crcl.radius == 0) {
        sprintf(cmdbuf,"float");
        return;
    }

    PrVector3 current_s_opencvf;
    current_s_opencvf[0] = crcl.center.x;
    current_s_opencvf[1] = crcl.center.y;
    current_s_opencvf[2] = 2*crcl.radius;

    PrVector3 desired_s_ff;
    transformFromOpenCVFToFF(desired_s_opencvf, desired_s_ff);
    PrVector3 current_s_ff;
    transformFromOpenCVFToFF(current_s_opencvf, current_s_ff);

    PrVector3 error_s_ff = desired_s_ff - current_s_ff;

    float z = estimateCircleDepth(f, diameter_real, crcl);

    PrMatrix3 Jv;
    getImageJacobianCFToFF(Jv, current_s_ff[0], current_s_ff[1], z, f, diameter_real);

    PrMatrix3 Jv_inv;
    Jv.pseudoInverse(Jv_inv);

    //Compute the desired velocity of the feature in feature frame
    PrVector3 vel_f_ff = error_s_ff / t0;

    //Compute the desired velocity of the end effector in camera frame
    PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;

    PrVector3 vel_ee_eef;
    transformVelocityFromCFToEEF(vel_ee_cf, vel_ee_eef);

    PrVector3 vel_ee_bf;
    transformVelocityFromEEFToBF(x, vel_ee_eef, vel_ee_bf);

    // compute the next EE position for the next timestep given the desired EE velocity:
    PrVector3 step_ee_bf = vel_ee_bf * dt;

    PrVector desired_ee_pose_bf = x;
    desired_ee_pose_bf[0] += step_ee_bf[0];
    desired_ee_pose_bf[1] += step_ee_bf[1];
    desired_ee_pose_bf[2] += step_ee_bf[2];

    // Workspace limitation: the commanded position must stay inside a sphere around the base frame.
    // If it is outside, we move it back onto the surface of the sphere along the line to the origin.
    // This keeps the arm away from the singularity of the fully stretched arm.
    float distance_to_base = sqrt(desired_ee_pose_bf[0] * desired_ee_pose_bf[0]
                                  + desired_ee_pose_bf[1] * desired_ee_pose_bf[1]
                                  + desired_ee_pose_bf[2] * desired_ee_pose_bf[2]);
    if (distance_to_base > WORKSPACE_RADIUS) {
        float scale = WORKSPACE_RADIUS / distance_to_base;
        desired_ee_pose_bf[0] *= scale;
        desired_ee_pose_bf[1] *= scale;
        desired_ee_pose_bf[2] *= scale;
        putText(img, "workspace limit", cv::Point(5,62), FONT_HERSHEY_SIMPLEX, 0.3, CV_RGB(255,0,0), 1.2);
    }

    //Command the robot to go to the new desired position:
    sprintf(cmdbuf,"goto %.4f %.4f %.4f %.4f %.4f %.4f %.4f", desired_ee_pose_bf[0], desired_ee_pose_bf[1], desired_ee_pose_bf[2], 0.50, 0.50, -0.50, 0.50);

    putText(img,cmdbuf, cv::Point(5,50), FONT_HERSHEY_SIMPLEX, 0.3, CV_RGB(0,255,0), 1.2);
}
